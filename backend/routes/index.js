const express = require('express');
const { getClinicDate } = require('../utils/helpers');

const router = express.Router();

// Health check endpoint to verify API & server status
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'MediQueue API is running',
    clinicDate: getClinicDate(),
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Mount implemented feature route modules
router.use('/auth', require('./authRoutes'));
router.use('/doctors', require('./doctorRoutes'));
router.use('/schedules', require('./scheduleRoutes'));
router.use('/upload', require('./uploadRoutes'));
router.use('/queue', require('./queueRoutes'));
router.use('/dashboard', require('./dashboardRoutes'));
router.use('/patients', require('./patientRoutes'));
router.use('/payments', require('./paymentRoutes'));
router.use('/notifications', require('./notificationRoutes'));
router.use('/appointments', require('./appointmentRoutes'));

/*
 * TODO: Mount remaining feature route modules here as each module is implemented:
 *
 * router.use('/users', require('./userRoutes'));
 */

module.exports = router;
