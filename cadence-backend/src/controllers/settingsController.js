const axios = require('axios');
const { query } = require('../db/pool');
const { encrypt, decrypt } = require('../util/crypto');

async function profile(req, res) {
  try {
    const result = await query('SELECT id, telegram_chat_id, telegram_username, display_name, timezone FROM users WHERE id = $1', [req.user.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'User not found' });
    res.json({ profile: result.rows[0] });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function updateProfile(req, res) {
  const { display_name, timezone } = req.body;
  try {
    const result = await query(
      `UPDATE users SET display_name = COALESCE($2, display_name), timezone = COALESCE($3, timezone), updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 RETURNING id, telegram_chat_id, telegram_username, display_name, timezone`,
      [req.user.id, display_name, timezone]
    );
    res.json({ profile: result.rows[0] });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function work(req, res) {
  try {
    const result = await query('SELECT hours_per_day, working_days, rounding_minutes FROM users WHERE id = $1', [req.user.id]);
    res.json({ work: result.rows[0] });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function updateWork(req, res) {
  const { hours_per_day, working_days, rounding_minutes } = req.body;
  if (hours_per_day !== undefined && (Number(hours_per_day) <= 0 || Number(hours_per_day) > 24)) return res.status(400).json({ error: 'hours_per_day must be between 0 and 24' });
  if (rounding_minutes !== undefined && ![1, 5, 15, 30, 60].includes(Number(rounding_minutes))) return res.status(400).json({ error: 'rounding_minutes is invalid' });
  try {
    const result = await query(
      `UPDATE users SET hours_per_day = COALESCE($2, hours_per_day), working_days = COALESCE($3, working_days), rounding_minutes = COALESCE($4, rounding_minutes), updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 RETURNING hours_per_day, working_days, rounding_minutes`,
      [req.user.id, hours_per_day === undefined ? null : Number(hours_per_day), working_days || null, rounding_minutes === undefined ? null : Number(rounding_minutes)]
    );
    res.json({ work: result.rows[0] });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function getLlm(req, res) {
  try {
    const result = await query('SELECT user_id, provider, model, base_url, (api_key_encrypted IS NOT NULL) AS has_api_key FROM llm_settings WHERE user_id = $1', [req.user.id]);
    res.json({ llm: result.rows[0] || { provider: 'ollama', model: 'ornith:9b', base_url: 'http://host.docker.internal:11434', has_api_key: false } });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function updateLlm(req, res) {
  const { provider = 'ollama', model = 'ornith:9b', base_url, api_key } = req.body;
  if (!['ollama', 'openai', 'anthropic'].includes(provider)) return res.status(400).json({ error: 'Unsupported provider' });
  try {
    await query(
      `INSERT INTO llm_settings (user_id, provider, model, base_url, api_key_encrypted)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE SET provider = EXCLUDED.provider, model = EXCLUDED.model, base_url = EXCLUDED.base_url,
       api_key_encrypted = CASE WHEN EXCLUDED.api_key_encrypted IS NULL THEN llm_settings.api_key_encrypted ELSE EXCLUDED.api_key_encrypted END,
       updated_at = CURRENT_TIMESTAMP`,
      [req.user.id, provider, model, base_url || null, api_key ? encrypt(api_key) : null]
    );
    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function testLlm(req, res) {
  const saved = await query('SELECT provider, model, base_url, api_key_encrypted FROM llm_settings WHERE user_id = $1', [req.user.id]);
  const current = saved.rows[0] || {};
  const settings = {
    provider: req.body.provider || current.provider || 'ollama',
    model: req.body.model || current.model || 'ornith:9b',
    base_url: req.body.base_url || current.base_url || undefined,
    api_key: req.body.api_key || (current.api_key_encrypted ? decrypt(current.api_key_encrypted) : undefined),
  };
  try {
    await axios.post(`${process.env.LLM_CLIENT_URL || 'http://cadence-llm-client:8000'}/extract`, { text: 'Return no actions for this connection test.', user_id: req.user.id, llm_settings: settings }, { headers: { Authorization: `Bearer ${process.env.INTERNAL_API_SECRET || ''}` }, timeout: 65000 });
    res.json({ ok: true, message: `${settings.provider} connection succeeded` });
  } catch (error) { res.status(502).json({ ok: false, message: error.response?.data?.detail || 'LLM connection failed' }); }
}

module.exports = { profile, updateProfile, work, updateWork, getLlm, updateLlm, testLlm };
