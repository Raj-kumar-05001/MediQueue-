const Notification = require('../models/Notification');
const { emitToUser, SOCKET_EVENTS } = require('../sockets');

/**
 * Persist a Notification document in MongoDB and emit a real-time
 * 'notification:new' Socket.IO event to the target user.
 *
 * @param {import('socket.io').Server|null|undefined} io - Socket.IO server instance
 * @param {Object} payload
 * @param {string|import('mongoose').Types.ObjectId} payload.userId - Recipient user ID
 * @param {string} payload.title - Notification title
 * @param {string} payload.message - Notification body text
 * @param {'appointment'|'queue'|'payment'|'system'} [payload.type='system'] - Category
 * @param {string|import('mongoose').Types.ObjectId|null} [payload.relatedId=null] - Referenced document ID
 * @param {string|null} [payload.relatedModel=null] - Referenced model name (e.g. 'Appointment')
 * @returns {Promise<import('mongoose').Document>} The created Notification document
 */
async function createNotification(
  io,
  { userId, title, message, type = 'system', relatedId = null, relatedModel = null } = {}
) {
  if (!userId) {
    throw new Error('Recipient userId is required to create a notification');
  }
  if (!title || typeof title !== 'string' || !title.trim()) {
    throw new Error('Notification title is required');
  }
  if (!message || typeof message !== 'string' || !message.trim()) {
    throw new Error('Notification message is required');
  }

  const notification = await Notification.create({
    userId,
    title: title.trim(),
    message: message.trim(),
    type,
    relatedId: relatedId || null,
    relatedModel: relatedModel || null,
  });

  // Real-time delivery should never break the persisted notification if sockets are unavailable
  if (io) {
    try {
      const payload =
        typeof notification.toObject === 'function'
          ? notification.toObject()
          : notification;

      emitToUser(io, userId, SOCKET_EVENTS.NOTIFICATION_NEW, payload);
    } catch (socketError) {
      console.error(
        `[Notification] Failed emitting '${SOCKET_EVENTS.NOTIFICATION_NEW}' to user=${userId}: ${socketError.message}`
      );
    }
  }

  return notification;
}

createNotification.createNotification = createNotification;

module.exports = createNotification;
