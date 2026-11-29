const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

/**
 * Real-time event names emitted by controllers and services.
 * Clients listen for these events; they are not accepted from clients.
 */
const SOCKET_EVENTS = Object.freeze({
  QUEUE_UPDATED: 'queue:updated',
  QUEUE_PATIENT_CALLED: 'queue:patientCalled',
  QUEUE_POSITION_UPDATE: 'queue:positionUpdate',
  QUEUE_NEW_CHECK_IN: 'queue:newCheckIn',
  NOTIFICATION_NEW: 'notification:new',
});

// Tracks active socket IDs per authenticated user (supports multi-tab sessions)
const userSockets = new Map();

/**
 * Extract bearer or raw JWT token from Socket.IO handshake auth or headers.
 */
function extractToken(socket) {
  const authToken = socket?.handshake?.auth?.token;
  const headerAuth = socket?.handshake?.headers?.authorization;

  let rawToken = null;

  if (typeof authToken === 'string' && authToken.trim()) {
    rawToken = authToken.trim();
  } else if (typeof headerAuth === 'string' && headerAuth.trim()) {
    rawToken = headerAuth.trim();
  }

  if (!rawToken) return null;

  if (rawToken.startsWith('Bearer ')) {
    rawToken = rawToken.slice(7).trim();
  }

  return rawToken || null;
}

/**
 * Normalize a room ID argument sent as either a string or { doctorId } object.
 */
function extractDoctorId(payload) {
  let raw = '';

  if (typeof payload === 'string') {
    raw = payload.trim();
  } else if (payload && typeof payload === 'object' && payload.doctorId != null) {
    raw = String(payload.doctorId).trim();
  }

  if (!raw || raw.length > 128 || /\s/.test(raw)) {
    return null;
  }

  return raw;
}

/**
 * Invoke a Socket.IO acknowledgement callback safely if one was provided.
 */
function safeAck(ack, response) {
  if (typeof ack === 'function') {
    ack(response);
  }
}

/**
 * Leave all custom rooms tracked for a socket and clear the tracking set.
 */
function cleanupSocketRooms(socket, joinedRooms) {
  const roomsToLeave = new Set(joinedRooms);
  if (socket.rooms) {
    for (const room of socket.rooms) {
      if (room !== socket.id) {
        roomsToLeave.add(room);
      }
    }
  }

  for (const room of roomsToLeave) {
    try {
      socket.leave(room);
    } catch (err) {
      console.warn(`[Socket] Failed leaving room ${room} for ${socket.id}: ${err.message}`);
    }
  }
  joinedRooms.clear();
}

/**
 * Authenticate incoming Socket.IO connections using JWT from handshake auth.
 */
async function authenticateSocket(socket, next) {
  try {
    const token = extractToken(socket);

    if (!token) {
      console.warn(`[Socket] Connection rejected (${socket.id}): Authentication token missing`);
      const err = new Error('Authentication error: Token missing');
      err.data = { code: 'TOKEN_MISSING' };
      return next(err);
    }

    if (!process.env.JWT_SECRET) {
      console.error('[Socket] JWT_SECRET is not configured in environment variables');
      const err = new Error('Authentication error: Server configuration error');
      err.data = { code: 'SERVER_CONFIG_ERROR' };
      return next(err);
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const tokenUserId = decoded?.id || decoded?._id || decoded?.userId;

    if (!tokenUserId) {
      console.warn(`[Socket] Connection rejected (${socket.id}): Token missing user identifier`);
      const err = new Error('Authentication error: Invalid token payload');
      err.data = { code: 'INVALID_TOKEN' };
      return next(err);
    }

    // Verify user status against MongoDB when database connection is active
    if (mongoose.connection.readyState === 1) {
      const user = await User.findById(tokenUserId).select('role isActive');

      if (!user) {
        console.warn(`[Socket] Connection rejected (${socket.id}): User ${tokenUserId} not found`);
        const err = new Error('Authentication error: User no longer exists');
        err.data = { code: 'USER_NOT_FOUND' };
        return next(err);
      }

      if (!user.isActive) {
        console.warn(`[Socket] Connection rejected (${socket.id}): User ${tokenUserId} is deactivated`);
        const err = new Error('Authentication error: Account deactivated');
        err.data = { code: 'ACCOUNT_DEACTIVATED' };
        return next(err);
      }

      socket.userId = user._id.toString();
      socket.userRole = user.role;
    } else if (process.env.NODE_ENV !== 'production') {
      // Allow isolated non-production/test usage when DB is not connected
      console.warn(
        `[Socket] MongoDB not connected; using decoded JWT claims for socket ${socket.id}`
      );
      socket.userId = String(tokenUserId);
      socket.userRole = decoded.role || null;
    } else {
      console.error('[Socket] Cannot authenticate socket in production while database is disconnected');
      const err = new Error('Authentication error: Service temporarily unavailable');
      err.data = { code: 'SERVICE_UNAVAILABLE' };
      return next(err);
    }

    socket.data = socket.data || {};
    socket.data.userId = socket.userId;
    socket.data.userRole = socket.userRole;

    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      console.warn(`[Socket] Connection rejected (${socket.id}): Token expired`);
      const err = new Error('Authentication error: Token expired');
      err.data = { code: 'TOKEN_EXPIRED' };
      return next(err);
    }

    if (error.name === 'JsonWebTokenError' || error.name === 'NotBeforeError') {
      console.warn(`[Socket] Connection rejected (${socket.id}): Invalid token (${error.message})`);
      const err = new Error('Authentication error: Invalid token');
      err.data = { code: 'INVALID_TOKEN' };
      return next(err);
    }

    console.error(`[Socket] Unexpected auth error (${socket.id}): ${error.message}`);
    return next(new Error('Authentication error'));
  }
}

/**
 * Initialize Socket.IO authentication middleware, room management, and lifecycle handlers.
 *
 * @param {import('socket.io').Server} io - Socket.IO server instance
 */
function initializeSocket(io) {
  if (!io) {
    throw new Error('Socket.IO server instance is required to initialize sockets');
  }

  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    const joinedRooms = new Set();
    const userRoom = `user:${socket.userId}`;

    // Automatically subscribe authenticated socket to its personal notification room
    socket.join(userRoom);
    joinedRooms.add(userRoom);

    if (!userSockets.has(socket.userId)) {
      userSockets.set(socket.userId, new Set());
    }
    userSockets.get(socket.userId).add(socket.id);

    console.log(
      `[Socket] Connected: socketId=${socket.id} userId=${socket.userId} role=${socket.userRole} activeSockets=${userSockets.get(socket.userId).size}`
    );

    // Subscribe to a specific doctor's live queue updates
    socket.on('joinQueue', (payload, callback) => {
      const ack = typeof payload === 'function' ? payload : callback;
      const doctorId = extractDoctorId(payload);

      if (!doctorId) {
        console.warn(`[Socket] Invalid joinQueue payload from ${socket.id} (user=${socket.userId})`);
        return safeAck(ack, { success: false, message: 'Valid doctorId is required' });
      }

      const room = `queue:${doctorId}`;
      socket.join(room);
      joinedRooms.add(room);

      console.log(`[Socket] ${socket.id} (user=${socket.userId}) joined ${room}`);
      return safeAck(ack, { success: true, room });
    });

    // Unsubscribe from a specific doctor's live queue updates
    socket.on('leaveQueue', (payload, callback) => {
      const ack = typeof payload === 'function' ? payload : callback;
      const doctorId = extractDoctorId(payload);

      if (!doctorId) {
        console.warn(`[Socket] Invalid leaveQueue payload from ${socket.id} (user=${socket.userId})`);
        return safeAck(ack, { success: false, message: 'Valid doctorId is required' });
      }

      const room = `queue:${doctorId}`;
      socket.leave(room);
      joinedRooms.delete(room);

      console.log(`[Socket] ${socket.id} (user=${socket.userId}) left ${room}`);
      return safeAck(ack, { success: true, room });
    });

    // Subscribe to the authenticated user's role-based dashboard room
    socket.on('joinDashboard', (payload, callback) => {
      const ack = typeof payload === 'function' ? payload : callback;

      if (!socket.userRole) {
        console.warn(`[Socket] joinDashboard denied for ${socket.id}: userRole unavailable`);
        return safeAck(ack, { success: false, message: 'User role is unavailable' });
      }

      const dashboardRoom = `dashboard:${socket.userRole}`;
      socket.join(dashboardRoom);
      joinedRooms.add(dashboardRoom);

      console.log(`[Socket] ${socket.id} (user=${socket.userId}) joined ${dashboardRoom}`);
      return safeAck(ack, { success: true, room: dashboardRoom });
    });

    socket.on('disconnecting', (reason) => {
      const roomsList = Array.from(joinedRooms);
      if (roomsList.length > 0) {
        console.log(
          `[Socket] Disconnecting: socketId=${socket.id} userId=${socket.userId} reason=${reason} leavingRooms=[${roomsList.join(', ')}]`
        );
      }
      cleanupSocketRooms(socket, joinedRooms);
    });

    socket.on('disconnect', (reason) => {
      cleanupSocketRooms(socket, joinedRooms);

      const sockets = userSockets.get(socket.userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          userSockets.delete(socket.userId);
        }
      }

      const remaining = userSockets.get(socket.userId)?.size || 0;
      console.log(
        `[Socket] Disconnected: socketId=${socket.id} userId=${socket.userId} role=${socket.userRole} reason=${reason} remainingSockets=${remaining}`
      );
    });

    socket.on('error', (err) => {
      console.error(`[Socket] Error on socket ${socket.id} (user=${socket.userId}): ${err.message}`);
    });
  });

  console.log('[Socket] Socket.IO real-time layer initialized');
}

/**
 * Shared room emitter with defensive validation so controller emits never crash.
 */
function emitToRoom(io, prefix, targetId, event, data, targetLabel) {
  if (!io || typeof io.to !== 'function') {
    console.warn(`[Socket] Cannot emit '${event}' to ${targetLabel}: invalid Socket.IO instance`);
    return false;
  }

  const normalizedTarget = targetId != null ? String(targetId).trim() : '';
  if (!normalizedTarget || typeof event !== 'string' || !event.trim()) {
    console.warn(`[Socket] emitTo${targetLabel} requires valid ${targetLabel} identifier and event name`);
    return false;
  }

  io.to(`${prefix}:${normalizedTarget}`).emit(event, data);
  return true;
}

/**
 * Emit a real-time event to every client subscribed to a doctor's queue room.
 *
 * @param {import('socket.io').Server} io - Socket.IO server instance
 * @param {string|import('mongoose').Types.ObjectId} doctorId - Doctor ID
 * @param {string} event - Socket event name (e.g. 'queue:updated')
 * @param {*} data - Event payload
 * @returns {boolean} Whether emission was attempted
 */
function emitToQueue(io, doctorId, event, data) {
  return emitToRoom(io, 'queue', doctorId, event, data, 'queue');
}

/**
 * Emit a real-time event to all active sockets belonging to a specific user.
 *
 * @param {import('socket.io').Server} io - Socket.IO server instance
 * @param {string|import('mongoose').Types.ObjectId} userId - Recipient user ID
 * @param {string} event - Socket event name (e.g. 'notification:new')
 * @param {*} data - Event payload
 * @returns {boolean} Whether emission was attempted
 */
function emitToUser(io, userId, event, data) {
  return emitToRoom(io, 'user', userId, event, data, 'user');
}

/**
 * Emit a real-time event to a role-based dashboard room.
 *
 * @param {import('socket.io').Server} io - Socket.IO server instance
 * @param {string} role - Target dashboard role ('admin', 'doctor', 'receptionist', 'patient')
 * @param {string} event - Socket event name
 * @param {*} data - Event payload
 * @returns {boolean} Whether emission was attempted
 */
function emitToDashboard(io, role, event, data) {
  return emitToRoom(io, 'dashboard', role, event, data, 'dashboard');
}

module.exports = {
  SOCKET_EVENTS,
  initializeSocket,
  emitToQueue,
  emitToUser,
  emitToDashboard,
};
