const tools = require('../mcp/tools');
const { processTaskPayload } = require('../services/llmClient');

async function getTasks(req, res) {
  try {
    const { status, priority, page = 0, limit = 50 } = req.query;
    const result = await tools.listTasks({
      user_id: req.user.id,
      status: status || null,
      priority: priority || null,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function createTask(req, res) {
  try {
    const { title, content, due_date, priority, category_id, project_id, tags } = req.body;
    if (!title) return res.status(400).json({ error: 'title is required' });

    const task = await tools.createTask({
      title,
      content,
      due_date,
      priority,
      category_id,
      project_id,
      tags,
      user_id: req.user.id,
      source: 'manual',
    });
    res.status(201).json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function createAiTask(req, res) {
  try {
    const { text, audio_b64 } = req.body;
    if (!text && !audio_b64) {
      return res.status(400).json({ error: 'text or audio_b64 is required' });
    }

    const result = await processTaskPayload({
      text,
      audio_b64,
      user_id: req.user.id,
      correlation_id: `web_ai_${Date.now()}`,
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function updateTask(req, res) {
  try {
    const { id } = req.params;
    const fields = req.body;
    const task = await tools.updateTask({ task_id: id, fields, user_id: req.user.id });
    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function completeTask(req, res) {
  try {
    const { id } = req.params;
    const task = await tools.completeTask({ task_id: id, user_id: req.user.id });
    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function deleteTask(req, res) {
  try {
    const { id } = req.params;
    const result = await tools.deleteTask({ task_id: id, user_id: req.user.id });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function updateStatus(req, res) {
  try {
    const task = await tools.setStatus({ task_id: req.params.id, status: req.body.status, user_id: req.user.id });
    res.json(task);
  } catch (err) {
    res.status(err.message.includes('not found') ? 404 : 400).json({ error: err.message });
  }
}

module.exports = {
  getTasks,
  createTask,
  createAiTask,
  updateTask,
  completeTask,
  deleteTask,
  updateStatus,
};
