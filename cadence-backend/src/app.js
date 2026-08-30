const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const authController = require('./controllers/authController');
const taskController = require('./controllers/taskController');
const sseController = require('./controllers/sseController');
const categoryController = require('./controllers/categoryController');
const projectController = require('./controllers/projectController');
const timesheetController = require('./controllers/timesheetController');
const commentController = require('./controllers/commentController');
const pendingController = require('./controllers/pendingController');
const settingsController = require('./controllers/settingsController');
const exportController = require('./controllers/exportController');
const jiraController = require('./controllers/jiraController');
const mcpRouter = require('./mcp/server');

const app = express();
const jwtSecret = process.env.JWT_SECRET || 'jwt_secret_key_123';

// CORS configuration for web app
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  })
);

app.use(express.json({ limit: '15mb' })); // Support larger audio_b64 payloads
app.use(cookieParser());

// Auth middleware for REST API
const authMiddleware = (req, res, next) => {
  const token = req.cookies.token || (req.headers.authorization && req.headers.authorization.split(' ')[1]);
  if (!token) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const decoded = jwt.verify(token, jwtSecret);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

// Auth Endpoints
app.post('/api/auth/request-otp', authController.requestOtp);
app.post('/api/auth/verify-otp', authController.verifyOtp);
app.get('/api/auth/me', authMiddleware, authController.me);
app.post('/api/auth/logout', authController.logout);

// Tasks Endpoints (Protected)
app.get('/api/tasks', authMiddleware, taskController.getTasks);
app.post('/api/tasks', authMiddleware, taskController.createTask);
app.post('/api/tasks/ai', authMiddleware, taskController.createAiTask);
app.put('/api/tasks/:id', authMiddleware, taskController.updateTask);
app.patch('/api/tasks/:id/complete', authMiddleware, taskController.completeTask);
app.post('/api/tasks/:id/status', authMiddleware, taskController.updateStatus);
app.delete('/api/tasks/:id', authMiddleware, taskController.deleteTask);

// User-owned categories, projects, and timesheet entries
app.get('/api/categories', authMiddleware, categoryController.listCategories);
app.post('/api/categories', authMiddleware, categoryController.createCategory);
app.put('/api/categories/:id', authMiddleware, categoryController.updateCategory);
app.delete('/api/categories/:id', authMiddleware, categoryController.deleteCategory);
app.get('/api/projects', authMiddleware, projectController.listProjects);
app.post('/api/projects', authMiddleware, projectController.createProject);
app.put('/api/projects/:id', authMiddleware, projectController.updateProject);
app.delete('/api/projects/:id', authMiddleware, projectController.deleteProject);
app.get('/api/timesheet/entries', authMiddleware, timesheetController.listEntries);
app.post('/api/timesheet/entries', authMiddleware, timesheetController.createEntry);
app.put('/api/timesheet/entries/:id', authMiddleware, timesheetController.updateEntry);
app.delete('/api/timesheet/entries/:id', authMiddleware, timesheetController.deleteEntry);
app.get('/api/timesheet/summary', authMiddleware, timesheetController.summary);
app.get('/api/tasks/:taskId/comments', authMiddleware, commentController.listComments);
app.post('/api/tasks/:taskId/comments', authMiddleware, commentController.createComment);
app.post('/api/input/process', authMiddleware, pendingController.processInput);
app.get('/api/pending', authMiddleware, pendingController.listPending);
app.get('/api/pending/:id', authMiddleware, pendingController.getPending);
app.post('/api/pending/:id/approve', authMiddleware, pendingController.approve);
app.patch('/api/pending/:id', authMiddleware, pendingController.update);
app.post('/api/pending/:id/discard', authMiddleware, pendingController.discard);
app.get('/api/settings/profile', authMiddleware, settingsController.profile);
app.put('/api/settings/profile', authMiddleware, settingsController.updateProfile);
app.get('/api/settings/work', authMiddleware, settingsController.work);
app.put('/api/settings/work', authMiddleware, settingsController.updateWork);
app.get('/api/settings/llm', authMiddleware, settingsController.getLlm);
app.put('/api/settings/llm', authMiddleware, settingsController.updateLlm);
app.post('/api/settings/llm/test', authMiddleware, settingsController.testLlm);
app.post('/api/timesheet/export', authMiddleware, exportController.exportTimesheet);
app.get('/api/jira/connection', authMiddleware, jiraController.getConnection);
app.put('/api/jira/connection', authMiddleware, jiraController.saveConnection);
app.post('/api/jira/test', authMiddleware, jiraController.testConnection);
app.post('/api/jira/projects', authMiddleware, jiraController.projects);
app.post('/api/jira/sync', authMiddleware, jiraController.sync);
app.post('/api/jira/comments/:commentId/push', authMiddleware, jiraController.pushComment);

// Server-Sent Events Endpoint (Protected)
app.get('/api/sse', authMiddleware, sseController.handleSse);

// MCP Tool Router (Protected via Bearer Token)
app.use('/mcp', mcpRouter);

module.exports = app;
