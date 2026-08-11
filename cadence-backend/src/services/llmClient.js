const axios = require('axios');

const llmClientUrl = process.env.LLM_CLIENT_URL || 'http://localhost:8000';
const internalSecret = process.env.INTERNAL_API_SECRET || 'internal_secret_key_123';

async function processTaskPayload({ audio_b64, text, user_id, correlation_id }) {
  try {
    const response = await axios.post(
      `${llmClientUrl}/process`,
      {
        audio_b64,
        text,
        user_id,
        correlation_id,
      },
      {
        headers: {
          Authorization: `Bearer ${internalSecret}`,
          'Content-Type': 'application/json',
        },
        timeout: 65000, // 65 seconds HTTP request timeout (LLM client enforces 60s internally)
      }
    );
    return response.data;
  } catch (err) {
    if (err.code === 'ECONNABORTED' || (err.response && err.response.status === 504)) {
      throw new Error('LLM call timed out after 60 seconds');
    }
    const detail = err.response && err.response.data && err.response.data.detail;
    throw new Error(detail || err.message || 'Error processing request with LLM client');
  }
}

module.exports = {
  processTaskPayload,
};
