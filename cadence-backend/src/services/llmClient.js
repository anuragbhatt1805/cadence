const axios = require('axios');
const { query } = require('../db/pool');
const { decrypt } = require('../util/crypto');

const llmClientUrl = process.env.LLM_CLIENT_URL || 'http://localhost:8000';
const internalSecret = process.env.INTERNAL_API_SECRET || 'internal_secret_key_123';

async function getUserLlmSettings(userId) {
  const result = await query('SELECT provider, model, base_url, api_key_encrypted FROM llm_settings WHERE user_id = $1', [userId]);
  if (!result.rows.length) return null;
  const settings = result.rows[0];
  return { provider: settings.provider, model: settings.model, base_url: settings.base_url, ...(settings.api_key_encrypted ? { api_key: decrypt(settings.api_key_encrypted) } : {}) };
}

async function extractIntentPayload({ audio_b64, text, user_id, correlation_id }) {
  try {
    const response = await axios.post(
      `${llmClientUrl}/extract`,
      { audio_b64, text, user_id, correlation_id, llm_settings: await getUserLlmSettings(user_id) },
      {
        headers: { Authorization: `Bearer ${internalSecret}`, 'Content-Type': 'application/json' },
        timeout: 65000,
      }
    );
    return response.data;
  } catch (err) {
    if (err.code === 'ECONNABORTED' || err.response?.status === 504) throw new Error('Intent extraction timed out after 60 seconds');
    throw new Error(err.response?.data?.detail || err.message || 'Error extracting intents');
  }
}

module.exports = {
  extractIntentPayload,
  getUserLlmSettings,
};
