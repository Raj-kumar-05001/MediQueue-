const mongoose = require('mongoose');

const queueEntrySchema = new mongoose.Schema(
  {
    queueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Queue',
      required: [true, 'Queue ID is required'],
    },
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: [true, 'Appointment ID is required'],
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient ID is required'],
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: [true, 'Doctor ID is required'],
    },
    tokenNumber: {
      type: Number,
      required: [true, 'Token number is required'],
      min: [1, 'Token number must be at least 1'],
    },
    status: {
      type: String,
      enum: {
        values: [
          'waiting',
          'called',
          'in-progress',
          'completed',
          'skipped',
          'cancelled',
        ],
        message: '{VALUE} is not a valid queue entry status',
      },
      default: 'waiting',
    },
    checkedInAt: {
      type: Date,
      default: Date.now,
    },
    calledAt: {
      type: Date,
      default: null,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Guarantee unique sequential token numbers within a single queue
queueEntrySchema.index({ queueId: 1, tokenNumber: 1 }, { unique: true });
queueEntrySchema.index({ queueId: 1, status: 1 });

module.exports = mongoose.model('QueueEntry', queueEntrySchema);
