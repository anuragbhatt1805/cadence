const { query } = require('../db/pool');
const { extractIntentPayload } = require('../services/llmClient');
const pending = require('../services/pendingIntents');

async function processInput(req, res) {
  const { text, audio_b64 } = req.body;
  if (!text && !audio_b64) return res.status(400).json({ error: 'text or audio_b64 is required' });
  try {
    const extracted = await extractIntentPayload({ text, audio_b64, user_id: req.user.id });
    const bundle = await pending.prepareBundle({ userId: req.user.id, source: audio_b64 ? 'web_voice' : 'web_text', rawTranscript: extracted.transcript || text, extracted });
    res.status(201).json({ pending_id: bundle.id, intents: bundle.intents, questions: bundle.questions, expires_at: bundle.expires_at });
  } catch (error) { res.status(502).json({ error: error.message }); }
}

async function listPending(req, res) {
  await pending.expireBundles();
  const result = await query("SELECT * FROM pending_intents WHERE user_id = $1 AND status = 'pending' ORDER BY created_at DESC", [req.user.id]);
  res.json({ pending: result.rows });
}

async function getPending(req, res) {
  const result = await query('SELECT * FROM pending_intents WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!result.rows.length) return res.status(404).json({ error: 'Pending bundle not found' });
  res.json({ pending: result.rows[0] });
}

async function approve(req, res) {
  try { res.json({ success: true, results: await pending.approveBundle(req.params.id, req.user.id) }); }
  catch (error) { res.status(error.message.includes('not found') ? 404 : 409).json({ error: error.message }); }
}

async function update(req, res) {
  try {
    const bundle = await pending.updateBundle(req.params.id, req.user.id, req.body);
    res.json({ pending: bundle });
  } catch (error) {
    res.status(error.message.includes('not found') ? 404 : 400).json({ error: error.message });
  }
}

async function discard(req, res) {
  const result = await query("UPDATE pending_intents SET status = 'discarded', resolved_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2 AND status = 'pending' RETURNING id", [req.params.id, req.user.id]);
  if (!result.rows.length) return res.status(404).json({ error: 'Pending bundle not found' });
  res.json({ success: true, id: result.rows[0].id });
}

module.exports = { processInput, listPending, getPending, approve, update, discard };
