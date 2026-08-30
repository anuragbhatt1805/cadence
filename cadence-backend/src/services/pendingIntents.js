const { query } = require('../db/pool');
const tools = require('../mcp/tools');

const expiryMinutes = 10;

function parseDuration(value) {
  if (value === null || value === undefined || value === '') return null;
  if (Number.isFinite(Number(value))) return Math.round(Number(value));
  const text = String(value).toLowerCase();
  if (text.includes('half an hour')) return 30;
  const hours = text.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
  const minutes = text.match(/(\d+)\s*(?:minutes?|mins?|m)\b/);
  const total = (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0);
  return total > 0 ? Math.round(total) : null;
}

function normalizeEntryDate(value) {
  if (!value) return new Date().toISOString().slice(0, 10);
  const text = String(value).trim().toLowerCase();
  const now = new Date();
  if (text === 'today') return now.toISOString().slice(0, 10);
  if (text === 'yesterday') { now.setDate(now.getDate() - 1); return now.toISOString().slice(0, 10); }
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const day = weekdays.findIndex((item) => text.includes(item));
  if (day >= 0) {
    const delta = (now.getDay() - day + 7) % 7;
    now.setDate(now.getDate() - delta);
    return now.toISOString().slice(0, 10);
  }
  return null;
}

async function resolveContext(userId) {
  const [categories, projects, tasks] = await Promise.all([
    query('SELECT id, name FROM categories WHERE user_id = $1 ORDER BY name', [userId]),
    query('SELECT id, name, category_id FROM projects WHERE user_id = $1 AND archived = false ORDER BY name', [userId]),
    query("SELECT id, title, category_id, project_id FROM tasks WHERE user_id = $1 AND status NOT IN ('done', 'cancelled')", [userId]),
  ]);
  return { categories: categories.rows, projects: projects.rows, tasks: tasks.rows };
}

async function matchTask(userId, ref) {
  if (!ref) return null;
  const result = await query(
    `SELECT id, title, category_id, project_id, similarity(lower($2), lower(title)) AS score
     FROM tasks
     WHERE user_id = $1 AND status NOT IN ('done', 'cancelled')
       AND (lower(title) LIKE '%' || lower($2) || '%' OR lower($2) LIKE '%' || lower(title) || '%')
     ORDER BY (lower(title) LIKE '%' || lower($2) || '%') DESC, score DESC LIMIT 2`,
    [userId, ref]
  );
  if (result.rows.length === 1 && (Number(result.rows[0].score) >= 0.8 || result.rows[0].title.toLowerCase().includes(String(ref).toLowerCase()))) return { ...result.rows[0], ambiguous: false };
  if (result.rows.length > 1 && Number(result.rows[0].score) >= 0.8 && Number(result.rows[1].score) >= 0.8) return { candidates: result.rows, ambiguous: true };
  return { new_task: true, ambiguous: false };
}

async function resolveIntents(userId, extractedIntents, initialQuestions = []) {
  const context = await resolveContext(userId);
  const questions = Array.isArray(initialQuestions) ? [...initialQuestions] : [];
  const intents = [];
  for (const raw of Array.isArray(extractedIntents) ? extractedIntents : []) {
    const intent = { ...raw };
    if (intent.category_id && !intent.category) {
      const category = context.categories.find((item) => item.id === intent.category_id);
      if (category) intent.category = category.name;
    }
    if (intent.project_id && !intent.project) {
      const project = context.projects.find((item) => item.id === intent.project_id);
      if (project) intent.project = project.name;
    }
    const reference = intent.task_ref || (['log_time', 'complete_task', 'update_status', 'add_comment'].includes(intent.type) ? intent.title : null);
    if (reference) {
      const match = await matchTask(userId, reference);
      intent.task_match = match;
      if (match.ambiguous) questions.push(`Which task matches "${reference}"?`);
      if (match.new_task && ['log_time', 'complete_task', 'update_status', 'add_comment'].includes(intent.type)) {
        intent.create_if_missing = true;
        questions.push(`No task found for "${reference}". Create a new task?`);
      }
    }
    if (intent.category) {
      const category = context.categories.find((item) => item.name.toLowerCase() === String(intent.category).toLowerCase());
      if (category) intent.category_id = category.id;
      else questions.push(`Which category should be used for "${intent.category}"?`);
    }
    if (intent.project) {
      const project = context.projects.find((item) => item.name.toLowerCase() === String(intent.project).toLowerCase());
      if (project) {
        intent.project_id = project.id;
        if (!intent.category_id) intent.category_id = project.category_id;
      }
      else questions.push(`Which project should be used for "${intent.project}"?`);
    }
    if (intent.duration_text && !intent.minutes) intent.minutes = parseDuration(intent.duration_text);
    if (intent.type === 'log_time' || intent.type === 'create_timesheet_entry') intent.date = normalizeEntryDate(intent.date);
    if ((intent.type === 'log_time' || intent.type === 'create_timesheet_entry') && !intent.minutes) {
      questions.push(`How much time should be logged for "${intent.title || intent.task_ref || 'this entry'}"?`);
    }
    intents.push(intent);
  }
  if (!intents.length) questions.push('I could not identify a task or timesheet entry. What should I add?');
  return { intents, questions: [...new Set(questions)] };
}

async function prepareBundle({ userId, source, rawTranscript, extracted, telegramChatId, telegramMessageId }) {
  const resolved = await resolveIntents(userId, extracted.intents, extracted.questions);

  const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);
  const result = await query(
    `INSERT INTO pending_intents (user_id, source, raw_transcript, intents, questions, telegram_chat_id, telegram_message_id, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [userId, source, rawTranscript || null, JSON.stringify(resolved.intents), JSON.stringify(resolved.questions), telegramChatId || null, telegramMessageId || null, expiresAt]
  );
  return result.rows[0];
}

function taskIdFromIntent(intent) {
  return intent.task_match && intent.task_match.id ? intent.task_match.id : null;
}

async function executeBundle(bundle, userId) {
  if (bundle.user_id !== userId) throw new Error('Pending bundle does not belong to user');
  const intents = Array.isArray(bundle.intents) ? bundle.intents : [];
  const results = [];
  for (const intent of intents) {
    const taskId = taskIdFromIntent(intent);
    if (intent.type === 'create_task') {
      results.push(await tools.createTask({ title: intent.title || 'Untitled Task', content: intent.description, due_date: intent.due_date, priority: intent.priority || 'medium', category_id: intent.category_id, project_id: intent.project_id, tags: intent.tags || [], user_id: userId, source: bundle.source.includes('voice') ? 'voice' : 'text', raw_transcript: bundle.raw_transcript }));
    } else if (intent.type === 'log_time' || intent.type === 'create_timesheet_entry') {
      if (!intent.minutes) throw new Error(`Duration is required for ${intent.title || intent.task_ref || 'the timesheet entry'}`);
      results.push(await tools.createTimesheetEntry({ user_id: userId, task_id: taskId, category_id: intent.category_id, project_id: intent.project_id, title: intent.title || intent.task_ref || 'Work', description: intent.description || intent.comment, entry_date: intent.date || new Date().toISOString().slice(0, 10), minutes: intent.minutes, source: bundle.source.includes('voice') ? 'voice' : 'text' }));
    } else if (intent.type === 'complete_task') {
      if (taskId) results.push(await tools.completeTask({ task_id: taskId, user_id: userId }));
    } else if (intent.type === 'update_status') {
      if (!taskId) throw new Error(`A task is required for ${intent.title || intent.task_ref || 'the status update'}`);
      results.push(await tools.setStatus({ task_id: taskId, status: intent.status, user_id: userId }));
    } else if (intent.type === 'add_comment') {
      if (!taskId) throw new Error(`A task is required for ${intent.title || intent.task_ref || 'the comment'}`);
      results.push(await tools.addComment({ task_id: taskId, user_id: userId, body: intent.comment || intent.description || intent.content, minutes_spent: intent.minutes }));
    }
  }
  return results;
}

async function approveBundle(id, userId) {
  const bundleResult = await query(
    `UPDATE pending_intents
     SET status = 'approved', resolved_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND user_id = $2 AND status = 'pending' AND expires_at >= CURRENT_TIMESTAMP
       AND jsonb_array_length(questions) = 0
     RETURNING *`,
    [id, userId]
  );
  if (!bundleResult.rows.length) {
    const existing = await query('SELECT status, expires_at, questions FROM pending_intents WHERE id = $1 AND user_id = $2', [id, userId]);
    if (!existing.rows.length) throw new Error('Pending bundle not found');
    if (existing.rows[0].status !== 'pending') throw new Error(`Pending bundle is already ${existing.rows[0].status}`);
    if (new Date(existing.rows[0].expires_at) < new Date()) {
      await query("UPDATE pending_intents SET status = 'expired', resolved_at = CURRENT_TIMESTAMP WHERE id = $1 AND status = 'pending'", [id]);
      throw new Error('Pending bundle has expired');
    }
    if (Array.isArray(existing.rows[0].questions) && existing.rows[0].questions.length) throw new Error('Resolve all pending questions before approval');
    throw new Error('Pending bundle could not be approved');
  }
  const bundle = bundleResult.rows[0];
  return executeBundle(bundle, userId);
}

async function updateBundle(id, userId, { intent_index, updates = {}, question_index, answer }) {
  if (question_index !== undefined && (!Number.isInteger(question_index) || question_index < 0)) throw new Error('question_index must be a non-negative integer');
  if (question_index !== undefined && (answer === undefined || !String(answer).trim())) throw new Error('answer is required');
  if (intent_index !== undefined && (!Number.isInteger(intent_index) || intent_index < 0)) throw new Error('intent_index must be a non-negative integer');
  const allowed = ['title', 'description', 'content', 'task_ref', 'category', 'category_id', 'project', 'project_id', 'date', 'minutes', 'duration_text', 'status', 'comment', 'priority'];
  const patch = Object.fromEntries(Object.entries(updates).filter(([key]) => allowed.includes(key)));
  if (question_index === undefined && !Object.keys(patch).length) throw new Error('No editable fields provided');
  const current = await query('SELECT * FROM pending_intents WHERE id = $1 AND user_id = $2 AND status = \'pending\'', [id, userId]);
  if (!current.rows.length) throw new Error('Pending bundle not found');
  const bundle = current.rows[0];
  const intents = Array.isArray(bundle.intents) ? bundle.intents.map((intent) => ({ ...intent })) : [];
  if (intent_index !== undefined && !intents[intent_index]) throw new Error('Intent not found');
  if (intent_index !== undefined) Object.assign(intents[intent_index], patch);
  const questions = Array.isArray(bundle.questions) ? [...bundle.questions] : [];
  if (question_index !== undefined) {
    const question = questions[question_index];
    if (!question) throw new Error('Question not found');
    const target = intent_index === undefined ? intents.find((intent) => question.includes(intent.title || intent.task_ref || '')) : intents[intent_index];
    if (target) {
      const value = String(answer).trim();
      if (/how much time|duration/i.test(question)) target.minutes = parseDuration(value);
      else if (/category/i.test(question)) { target.category = value; delete target.category_id; }
      else if (/project/i.test(question)) { target.project = value; delete target.project_id; }
      else if (/which task|no task found/i.test(question)) { target.task_ref = value; delete target.task_match; }
    }
    questions.splice(question_index, 1);
  }
  const resolved = await resolveIntents(userId, intents, questions);
  const result = await query(
    `UPDATE pending_intents SET intents = $1, questions = $2 WHERE id = $3 AND user_id = $4 AND status = 'pending' RETURNING *`,
    [JSON.stringify(resolved.intents), JSON.stringify(resolved.questions), id, userId]
  );
  return result.rows[0];
}

async function expireBundles() {
  await query("UPDATE pending_intents SET status = 'expired', resolved_at = CURRENT_TIMESTAMP WHERE status = 'pending' AND expires_at < CURRENT_TIMESTAMP");
}

module.exports = { prepareBundle, approveBundle, updateBundle, expireBundles };
