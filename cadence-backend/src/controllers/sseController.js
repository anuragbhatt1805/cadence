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
    const events = (buffered || []).reverse();
    const lastEventId = req.headers['last-event-id'];
    const startIndex = lastEventId ? events.findIndex((item) => {
      try { return JSON.parse(item).id === lastEventId; } catch { return false; }
    }) : -1;
    const replay = startIndex >= 0 ? events.slice(startIndex + 1) : events;
    for (const item of replay) {
      let eventId = '';
      try { eventId = JSON.parse(item).id || ''; } catch { /* ignore malformed historical events */ }
      if (eventId) res.write(`id: ${eventId}\n`);
      res.write(`data: ${item}\n\n`);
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
      try {
        const eventId = JSON.parse(message).id;
        if (eventId) res.write(`id: ${eventId}\n`);
      } catch { /* preserve delivery for malformed legacy events */ }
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
