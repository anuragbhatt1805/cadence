const Redis = require('ioredis');

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

redis.on('connect', () => console.log('[Redis] Connected to Redis'));
redis.on('error', (err) => console.error('[Redis] Error:', err));

module.exports = redis;
