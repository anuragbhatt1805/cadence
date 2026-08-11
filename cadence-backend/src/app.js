const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const authController = require('./controllers/authController');
const taskController = require('./controllers/taskController');
const sseController = require('./controllers/sseController');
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
app.delete('/api/tasks/:id', authMiddleware, taskController.deleteTask);

// Server-Sent Events Endpoint (Protected)
app.get('/api/sse', authMiddleware, sseController.handleSse);

// MCP Tool Router (Protected via Bearer Token)
app.use('/mcp', mcpRouter);

module.exports = app;
