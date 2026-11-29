const mongoose = require('mongoose');

const timeFormatRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const scheduleExceptionSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: [true, 'Doctor ID is required'],
    },
    exceptionDate: {
      type: Date,
      required: [true, 'Exception date is required'],
    },
    isAvailable: {
      type: Boolean,
      required: [true, 'Availability flag is required'],
      default: false,
    },
    reason: {
      type: String,
      trim: true,
      default: 'On Leave',
      maxlength: [250, 'Reason cannot exceed 250 characters'],
    },
    // Optional custom hours if the doctor is partially available on this date
    startTime: {
      type: String,
      trim: true,
      validate: {
        validator: (val) => !val || timeFormatRegex.test(val),
        message: 'startTime must be in HH:MM 24-hour format',
      },
    },
    endTime: {
      type: String,
      trim: true,
      validate: {
        validator: (val) => !val || timeFormatRegex.test(val),
        message: 'endTime must be in HH:MM 24-hour format',
      },
    },
  },
  {
    timestamps: true,
  }
);

// Query exceptions for a doctor on a specific date or date range
scheduleExceptionSchema.index({ doctorId: 1, exceptionDate: 1 });

module.exports = mongoose.model('ScheduleException', scheduleExceptionSchema);
