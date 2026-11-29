const Notification = require('../models/Notification');
const { ErrorResponse } = require('../middleware/errorHandler');
const sendNotification = require('../utils/createNotification');
const {
  asyncHandler,
  getPagination,
  buildPaginationMeta,
} = require('../utils/helpers');

const VALID_NOTIFICATION_TYPES = ['appointment', 'queue', 'payment', 'system'];

/**
 * Internal helper used by controllers to persist a notification and emit
 * a real-time 'notification:new' Socket.IO event via utils/createNotification.
 * Supports both createNotification(io, payload) and createNotification(payload, io).
 *
 * @returns {Promise<import('mongoose').Document>}
 */
const createNotification = async (firstArg, secondArg = null) => {
  const isPayloadFirst =
    firstArg &&
    typeof firstArg === 'object' &&
    ('userId' in firstArg || 'title' in firstArg || 'message' in firstArg);

  const io = isPayloadFirst ? secondArg : firstArg;
  const payload = (isPayloadFirst ? firstArg : secondArg) || {};

  const normalizedType = VALID_NOTIFICATION_TYPES.includes(payload.type)
    ? payload.type
    : 'system';

  return sendNotification(io, {
    ...payload,
    type: normalizedType,
  });
};

/**
 * @desc    Get logged-in user's notifications (newest first) with pagination
 * @route   GET /api/notifications
 * @access  Protected
 */
const getUserNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 20, 100);
  const filter = { userId: req.user._id };

  if (req.query.isRead !== undefined) {
    filter.isRead = req.query.isRead === 'true';
  }

  if (req.query.type && VALID_NOTIFICATION_TYPES.includes(req.query.type)) {
    filter.type = req.query.type;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: req.user._id, isRead: false }),
  ]);

  res.status(200).json({
    success: true,
    data: notifications,
    unreadCount,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

/**
 * @desc    Mark a single notification as read
 * @route   PATCH /api/notifications/:id/read
 * @access  Protected
 */
const markAsRead = asyncHandler(async (req, res, next) => {
  const notification = await Notification.findById(req.params.id);

  if (!notification) {
    return next(new ErrorResponse('Notification not found', 404));
  }

  if (notification.userId.toString() !== req.user._id.toString()) {
    return next(
      new ErrorResponse('Not authorized to modify this notification', 403)
    );
  }

  if (!notification.isRead) {
    notification.isRead = true;
    await notification.save();
  }

  res.status(200).json({
    success: true,
    message: 'Notification marked as read',
    data: notification,
  });
});

/**
 * @desc    Mark all unread notifications of the logged-in user as read
 * @route   PATCH /api/notifications/read-all
 * @access  Protected
 */
const markAllAsRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { userId: req.user._id, isRead: false },
    { $set: { isRead: true } }
  );

  res.status(200).json({
    success: true,
    message: 'All notifications marked as read',
    data: {
      modifiedCount: result.modifiedCount,
    },
  });
});

module.exports = {
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  createNotification,
};
