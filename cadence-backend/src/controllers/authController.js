const jwt = require('jsonwebtoken');
const { query } = require('../db/pool');
const redis = require('../services/redis');
const { publishToBotOutbound } = require('../services/queue');
const crypto = require('crypto');

const jwtSecret = process.env.JWT_SECRET || 'jwt_secret_key_123';

async function findUserByUsernameOrChatId(input) {
  const cleanInput = input.replace(/^@/, '').trim();
  const res = await query(
    `SELECT * FROM users WHERE LOWER(telegram_username) = LOWER($1) OR CAST(telegram_chat_id AS TEXT) = $1`,
    [cleanInput]
  );
  return res.rows.length > 0 ? res.rows[0] : null;
}

async function requestOtp(req, res) {
  const { telegram_username } = req.body;
  if (!telegram_username) {
    return res.status(400).json({ error: 'telegram_username is required' });
  }

  try {
    const user = await findUserByUsernameOrChatId(telegram_username);
    if (!user) {
      return res.status(404).json({
        error: 'User not found. Please send /start to your Telegram bot first to register.',
      });
    }

    const throttleKey = `otp_requests:${user.id}`;
    const requestCount = await redis.incr(throttleKey);
    if (requestCount === 1) await redis.expire(throttleKey, 600);
    if (requestCount > 3) {
      return res.status(429).json({ error: 'Too many OTP requests. Please try again later.' });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();

    // Store OTP in Redis with 300s TTL
    await redis.set(`otp:${user.id}`, otp, 'EX', 300);
    await redis.del(`otp_attempts:${user.id}`);

    // Send OTP to Telegram via bot-outbound queue
    publishToBotOutbound({
      type: 'otp',
      chat_id: user.telegram_chat_id,
      code: otp,
      text: `🔑 Your Cadence web login code is: *${otp}*\n(Expires in 5 minutes)`,
    });

    res.json({ message: 'OTP sent to your Telegram chat' });
  } catch (err) {
    console.error('[Auth] Error in requestOtp:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function verifyOtp(req, res) {
  const { telegram_username, code } = req.body;
  if (!telegram_username || !code) {
    return res.status(400).json({ error: 'telegram_username and code are required' });
  }

  try {
    const user = await findUserByUsernameOrChatId(telegram_username);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check failed attempts counter
    const attemptsKey = `otp_attempts:${user.id}`;
    const failedAttempts = parseInt((await redis.get(attemptsKey)) || '0', 10);
    if (failedAttempts >= 5) {
      return res.status(429).json({ error: 'Too many failed verification attempts. Please request a new OTP code.' });
    }

    const storedOtp = await redis.get(`otp:${user.id}`);

    if (!storedOtp || storedOtp !== code.trim()) {
      // Increment failed attempts & set 10-minute TTL
      await redis.incr(attemptsKey);
      await redis.expire(attemptsKey, 600);
      return res.status(401).json({ error: 'Invalid or expired OTP code' });
    }

    // Delete OTP & reset attempts on successful verification
    await redis.del(`otp:${user.id}`);
    await redis.del(attemptsKey);

    // Generate JWT token
    const token = jwt.sign(
      { id: user.id, telegram_chat_id: user.telegram_chat_id, telegram_username: user.telegram_username },
      jwtSecret,
      { expiresIn: '7d' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === 'true',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      success: true,
      user: {
        id: user.id,
        telegram_username: user.telegram_username,
        display_name: user.display_name,
      },
    });
  } catch (err) {
    console.error('[Auth] Error in verifyOtp:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function me(req, res) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const userRes = await query('SELECT id, telegram_username, display_name, created_at FROM users WHERE id = $1', [req.user.id]);
    if (userRes.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    res.json({ user: userRes.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function logout(req, res) {
  res.clearCookie('token');
  res.json({ success: true, message: 'Logged out' });
}

module.exports = {
  requestOtp,
  verifyOtp,
  me,
  logout,
};
