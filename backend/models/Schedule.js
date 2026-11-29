const mongoose = require('mongoose');

const timeFormatRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const scheduleSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: [true, 'Doctor ID is required'],
    },
    dayOfWeek: {
      type: Number,
      required: [true, 'Day of week (0-6) is required'],
      min: [0, 'dayOfWeek must be between 0 (Sunday) and 6 (Saturday)'],
      max: [6, 'dayOfWeek must be between 0 (Sunday) and 6 (Saturday)'],
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      trim: true,
      match: [timeFormatRegex, 'startTime must be in HH:MM 24-hour format'],
    },
    endTime: {
      type: String,
      required: [true, 'End time is required'],
      trim: true,
      match: [timeFormatRegex, 'endTime must be in HH:MM 24-hour format'],
    },
    breakStart: {
      type: String,
      trim: true,
      default: null,
      validate: {
        validator: (val) => !val || timeFormatRegex.test(val),
        message: 'breakStart must be in HH:MM 24-hour format',
      },
    },
    breakEnd: {
      type: String,
      trim: true,
      default: null,
      validate: {
        validator: (val) => !val || timeFormatRegex.test(val),
        message: 'breakEnd must be in HH:MM 24-hour format',
      },
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    maxAppointments: {
      type: Number,
      min: [1, 'maxAppointments must be at least 1'],
    },
  },
  {
    timestamps: true,
  }
);

// Fast lookup of a doctor's shifts for a given weekday
scheduleSchema.index({ doctorId: 1, dayOfWeek: 1 });

module.exports = mongoose.model('Schedule', scheduleSchema);
