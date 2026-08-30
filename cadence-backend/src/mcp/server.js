const express = require('express');
const router = express.Router();
const tools = require('./tools');

// Simple bearer token middleware for MCP authentication
const mcpAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];
  const expectedToken = process.env.MCP_BEARER_TOKEN || 'mcp_secret_token_123';

  if (!token || token !== expectedToken) {
    return res.status(401).json({ error: 'Unauthorized MCP bearer token' });
  }
  next();
};

router.use(mcpAuth);

// List available tools
router.get('/tools', (req, res) => {
  res.json({
    tools: [
      {
        name: 'create_task',
        description: 'Create a new task in the database',
        parameters: { title: 'string', content: 'string?', due_date: 'ISO string?', priority: 'low|medium|high', user_id: 'UUID' },
      },
      {
        name: 'update_task',
        description: 'Update fields of an existing task',
        parameters: { task_id: 'UUID', fields: 'object' },
      },
      {
        name: 'list_tasks',
        description: 'List top tasks for a user sorted by priority and due date',
        parameters: { user_id: 'UUID', status: 'string?', priority: 'string?', limit: 'number?', page: 'number?' },
      },
      {
        name: 'complete_task',
        description: 'Mark a task as done',
        parameters: { task_id: 'UUID' },
      },
      {
        name: 'delete_task',
        description: 'Delete a task',
        parameters: { task_id: 'UUID' },
      },
      {
        name: 'cascade_priority',
        description: 'Cascade and rebalance priority across tasks',
        parameters: { task_id: 'UUID', new_priority: 'low|medium|high', user_id: 'UUID', reasoning: 'string?' },
      },
    ],
  });
});

// Tool invocation endpoint
router.post('/call', async (req, res) => {
  const { tool, arguments: args } = req.body;
  if (!args || typeof args !== 'object') return res.status(400).json({ error: 'arguments object is required' });
  if (['update_task', 'complete_task', 'delete_task'].includes(tool) && !args.user_id) {
    return res.status(400).json({ error: `user_id is required for ${tool}` });
  }
  try {
    let result;
    switch (tool) {
      case 'create_task':
        result = await tools.createTask(args);
        break;
      case 'update_task':
        result = await tools.updateTask(args);
        break;
      case 'list_tasks':
        result = await tools.listTasks(args);
        break;
      case 'complete_task':
        result = await tools.completeTask(args);
        break;
      case 'set_status':
        result = await tools.setStatus(args);
        break;
      case 'delete_task':
        result = await tools.deleteTask(args);
        break;
      case 'cascade_priority':
        result = await tools.cascadePriority(args);
        break;
      default:
        return res.status(400).json({ error: `Unknown tool: ${tool}` });
    }
    res.json({ success: true, result });
  } catch (err) {
    console.error(`[MCP] Error calling tool ${tool}:`, err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
