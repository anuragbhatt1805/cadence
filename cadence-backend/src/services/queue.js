const amqp = require('amqplib');
const { query } = require('../db/pool');
const { createTask, updateTask, listTasks, completeTask } = require('../mcp/tools');
const { processTaskPayload } = require('./llmClient');
const { setOutboundPublisher } = require('./notifier');

let channel = null;

async function initQueue() {
  const rabbitUrl = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672';
  try {
    const conn = await amqp.connect(rabbitUrl);

    conn.on('error', (err) => {
      console.error('[Queue] RabbitMQ connection error:', err.message);
    });

    conn.on('close', () => {
      console.warn('[Queue] RabbitMQ connection closed. Reconnecting in 5 seconds...');
      channel = null;
      setTimeout(initQueue, 5000);
    });

    channel = await conn.createChannel();

    await channel.assertQueue('bot-inbound', { durable: true });
    await channel.assertQueue('bot-outbound', { durable: true });

    channel.prefetch(5);

    // Register outbound publisher function with notifier
    setOutboundPublisher(publishToBotOutbound);

    console.log('[Queue] Connected to RabbitMQ. Listening on bot-inbound...');

    channel.consume('bot-inbound', async (msg) => {
      if (!msg) return;

      let payload;
      try {
        payload = JSON.parse(msg.content.toString());
      } catch (e) {
        console.error('[Queue] Malformed JSON in bot-inbound:', e);
        channel.ack(msg);
        return;
      }

      const { type, correlation_id, chat_id, message_id } = payload;

      try {
        await handleInboundMessage(payload);
        channel.ack(msg);
      } catch (err) {
        console.error(`[Queue] Error processing inbound type ${type}:`, err);
        channel.ack(msg); // ack so queue doesn't block, but notify user of failure

        // Publish error to bot-outbound so user gets feedback on failure
        publishToBotOutbound({
          type: 'error',
          chat_id,
          message_id,
          correlation_id,
          error: err.message || 'Processing failed',
          failure_step: getFailureStep(type, err),
        });
      }
    });
  } catch (err) {
    console.error('[Queue] Error initializing RabbitMQ connection:', err);
    setTimeout(initQueue, 5000);
  }
}

function getFailureStep(type, err) {
  if (err.message && err.message.includes('timed out')) return 'LLM Processing Timeout (60s limit reached)';
  if (type === 'task_voice') return 'Voice Processing / STT Extraction';
  if (type === 'task_text') return 'Text Extraction';
  if (type === 'register') return 'User Registration';
  return 'Database / Task Execution';
}

async function handleInboundMessage(payload) {
  const { type, telegram_chat_id, telegram_username, first_name, chat_id, message_id, correlation_id } = payload;

  if (type === 'register') {
    let userRes = await query('SELECT * FROM users WHERE telegram_chat_id = $1', [telegram_chat_id]);
    let user;
    if (userRes.rows.length === 0) {
      const username = telegram_username || `tg_${telegram_chat_id}`;
      const insertRes = await query(
        `INSERT INTO users (telegram_chat_id, telegram_username, display_name)
         VALUES ($1, $2, $3)
         ON CONFLICT (telegram_chat_id) DO UPDATE SET telegram_username = EXCLUDED.telegram_username
         RETURNING *`,
        [telegram_chat_id, username, first_name || username]
      );
      user = insertRes.rows[0];
    } else {
      user = userRes.rows[0];
    }

    publishToBotOutbound({
      type: 'register_response',
      chat_id: telegram_chat_id,
      correlation_id,
      user,
      text: `👋 Welcome ${first_name || user.telegram_username}! Cadence is ready.\n\n🔑 *Your Web Login Username:* \`@${user.telegram_username}\`\n(Use this username to log in at http://localhost:3000)`,
    });
    return;
  }

  // Resolve user_id for all task actions
  const userRes = await query('SELECT * FROM users WHERE telegram_chat_id = $1', [chat_id]);
  if (userRes.rows.length === 0) {
    throw new Error('User not registered. Please send /start first.');
  }
  const user = userRes.rows[0];
  const userId = user.id;

  if (type === 'task_voice' || type === 'task_text') {
    const result = await processTaskPayload({
      audio_b64: payload.audio_b64,
      text: payload.text,
      user_id: userId,
      correlation_id,
    });

    publishToBotOutbound({
      type: 'task_created_response',
      chat_id,
      message_id,
      correlation_id,
      task: result.task || result,
    });
    return;
  }

  if (type === 'task_manual') {
    const task = await createTask({
      title: payload.title,
      content: payload.content,
      due_date: payload.due_date,
      priority: payload.priority,
      user_id: userId,
      source: 'manual',
      skipTelegram: true,
    });

    publishToBotOutbound({
      type: 'task_created_response',
      chat_id,
      message_id,
      correlation_id,
      task,
    });
    return;
  }

  if (type === 'update_task') {
    const task = await updateTask({
      task_id: payload.task_id,
      fields: { [payload.field]: payload.value },
      skipTelegram: true,
    });

    publishToBotOutbound({
      type: 'task_updated_response',
      chat_id,
      message_id,
      correlation_id,
      task,
    });
    return;
  }

  if (type === 'complete_task') {
    const task = await completeTask({ task_id: payload.task_id, skipTelegram: true });

    publishToBotOutbound({
      type: 'task_completed_response',
      chat_id,
      message_id,
      correlation_id,
      task,
    });
    return;
  }

  if (type === 'list_tasks') {
    const page = payload.page || 0;

    // If task_id provided, fetch that specific task for detail view
    if (payload.task_id) {
      const taskRes = await query('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [payload.task_id, userId]);
      publishToBotOutbound({
        type: 'list_tasks_response',
        chat_id,
        message_id,
        correlation_id,
        task_id: payload.task_id,
        tasks: taskRes.rows,
        page: 0,
        has_more: false,
        total: taskRes.rows.length,
      });
      return;
    }

    const taskData = await listTasks({
      user_id: userId,
      status: 'pending',
      page,
      limit: 5,
    });

    publishToBotOutbound({
      type: 'list_tasks_response',
      chat_id,
      message_id,
      correlation_id,
      task_id: null,
      ...taskData,
    });
    return;
  }

  // Fallthrough for unknown message types
  throw new Error(`Unknown inbound message type: ${type}`);
}

function publishToBotOutbound(payload) {
  if (!channel) {
    console.error('[Queue] Cannot publish to bot-outbound: channel not ready');
    return;
  }
  channel.sendToQueue('bot-outbound', Buffer.from(JSON.stringify(payload)), { persistent: true });
}

module.exports = {
  initQueue,
  publishToBotOutbound,
};
