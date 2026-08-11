const redis = require('../services/redis');
const Redis = require('ioredis');

async function handleSse(req, res) {
  const userId = req.user.id;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // Send initial ping
  res.write(`data: ${JSON.stringify({ type: 'connected', time: new Date().toISOString() })}\n\n`);

  // Flush buffered events from Redis
  try {
    const buffered = await redis.lrange(`sse_buffer:${userId}`, 0, -1);
    if (buffered && buffered.length > 0) {
      // Send buffered events in chronological order (oldest first)
      for (const item of buffered.reverse()) {
        res.write(`data: ${item}\n\n`);
      }
    }
  } catch (err) {
    console.error('[SSE] Error flushing buffer:', err);
  }

  // Subscribe to Redis pub/sub for live notifications
  const redisSub = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
  const channel = `sse:${userId}`;

  redisSub.on('error', (err) => {
    console.error('[SSE] Redis subscriber connection error:', err);
    redisSub.disconnect();
  });

  await redisSub.subscribe(channel);

  redisSub.on('message', (chan, message) => {
    if (chan === channel) {
      res.write(`data: ${message}\n\n`);
    }
  });

  const keepAliveInterval = setInterval(() => {
    res.write(': ping\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAliveInterval);
    redisSub.unsubscribe(channel);
    redisSub.quit();
  });
}

module.exports = {
  handleSse,
};
