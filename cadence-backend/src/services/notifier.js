const { query } = require('../db/pool');
const redis = require('./redis');

let publishToBotOutbound = null;

function setOutboundPublisher(fn) {
  publishToBotOutbound = fn;
}

async function notifyUser(userId, type, payload, taskId = null, { skipTelegram = false } = {}) {
  try {
    // 1. Insert into notifications table
    const result = await query(
      `INSERT INTO notifications (user_id, task_id, type, payload) 
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [userId, taskId, type, JSON.stringify(payload)]
    );
    const notificationId = result.rows[0].id;

    // 2. Fetch user's telegram_chat_id and deliver to bot-outbound
    // skipTelegram=true when called from queue handlers that publish their own bot-outbound response
    if (!skipTelegram) {
      const userRes = await query('SELECT telegram_chat_id FROM users WHERE id = $1', [userId]);
      if (userRes.rows.length > 0 && userRes.rows[0].telegram_chat_id) {
        const chatId = userRes.rows[0].telegram_chat_id;
        if (publishToBotOutbound) {
          publishToBotOutbound({
            type,
            chat_id: chatId,
            task_id: taskId,
            payload,
            notification_id: notificationId,
          });
        }
      }
    }

    // 3. Publish to Redis pub/sub + channel buffer for SSE
    const sseEvent = JSON.stringify({
      id: notificationId,
      user_id: userId,
      type,
      payload,
      task_id: taskId,
      created_at: new Date().toISOString(),
    });

    await redis.publish(`sse:${userId}`, sseEvent);
    // Buffer last 20 events for offline reconnect
    await redis.lpush(`sse_buffer:${userId}`, sseEvent);
    await redis.ltrim(`sse_buffer:${userId}`, 0, 19);

    return notificationId;
  } catch (err) {
    console.error('[Notifier] Error in notifyUser:', err);
  }
}

module.exports = {
  notifyUser,
  setOutboundPublisher,
};
