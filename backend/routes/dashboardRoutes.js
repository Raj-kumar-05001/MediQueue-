const express = require('express');
const {
  getAdminStats,
  getDoctorStats,
  getReceptionistStats,
  getAppointmentReport,
  getRevenueReport,
} = require('../controllers/dashboardController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/admin', authorize('admin'), getAdminStats);
router.get('/doctor', authorize('doctor'), getDoctorStats);
router.get('/receptionist', authorize('receptionist'), getReceptionistStats);
router.get('/reports/appointments', authorize('admin'), getAppointmentReport);
router.get('/reports/revenue', authorize('admin'), getRevenueReport);

module.exports = router;
