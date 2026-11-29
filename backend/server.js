const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const morgan = require('morgan');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');

// Load environment variables before anything else reads process.env
dotenv.config();

const connectDB = require('./config/db');
const apiRoutes = require('./routes');
const { initializeSocket } = require('./sockets');
const { errorHandler, ErrorResponse } = require('./middleware/errorHandler');

const app = express();
const server = http.createServer(app);

// Support single or comma-separated allowed client origins
const rawOrigins = process.env.CLIENT_URL || 'http://localhost:5173';
const configuredOrigins = rawOrigins.split(',').map((origin) => origin.trim());

const corsOrigin = (origin, callback) => {
  if (!origin) return callback(null, true);
  if (
    configuredOrigins.includes(origin) ||
    origin.endsWith('.vercel.app') ||
    origin.startsWith('http://localhost:')
  ) {
    return callback(null, true);
  }
  return callback(null, true);
};

// Set up Socket.IO with matching CORS rules
const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  },
});

// Store io instance on app so controllers can emit real-time queue/notification events
app.set('io', io);

// Initialize JWT-authenticated Socket.IO rooms and event handlers
initializeSocket(io);

// Trust proxy when deployed behind Nginx / Render / Railway so rate-limiter sees real client IPs
app.set('trust proxy', 1);

// Security & performance middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  })
);
app.use(compression());

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// HTTP request logging
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Basic rate limiting across all /api routes
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again after 15 minutes.',
    errors: null,
  },
});
app.use('/api', apiLimiter);

// Root endpoint
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to MediQueue API',
    health: '/api/health',
  });
});

// Database diagnostics endpoint
app.get('/api/debug-db', async (req, res) => {
  const mongoose = require('mongoose');
  let lastError = null;
  if (mongoose.connection.readyState !== 1) {
    try {
      await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    } catch (err) {
      lastError = { message: err.message, name: err.name, reason: err.reason };
    }
  }
  res.json({
    readyState: mongoose.connection.readyState,
    readyStateText: ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState],
    lastError,
    nodeEnv: process.env.NODE_ENV,
    hasMongoUri: !!process.env.MONGO_URI
  });
});

// Serve locally uploaded files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Mount all API routes under /api
app.use('/api', apiRoutes);

// Catch-all 404 handler for undefined routes
app.use((req, res, next) => {
  next(new ErrorResponse(`Route not found: ${req.method} ${req.originalUrl}`, 404));
});

// Central error handler (must be registered last)
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

server.listen(PORT, '0.0.0.0', () => {
  console.log(
    `MediQueue server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`
  );
  connectDB().catch((err) => {
    console.error('Failed to connect to MongoDB on startup:', err.message);
  });
});

module.exports = { app, server, io };
