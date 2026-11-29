const mongoose = require('mongoose');

const queueSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: [true, 'Doctor ID is required'],
    },
    queueDate: {
      type: String,
      required: [true, 'Queue date (YYYY-MM-DD) is required'],
      trim: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'queueDate must be in YYYY-MM-DD format'],
    },
    lastToken: {
      type: Number,
      default: 0,
      min: [0, 'lastToken cannot be negative'],
    },
    currentEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QueueEntry',
      default: null,
    },
    status: {
      type: String,
      enum: ['open', 'closed'],
      default: 'open',
    },
  },
  {
    timestamps: true,
  }
);

// Only one queue instance per doctor per day
queueSchema.index({ doctorId: 1, queueDate: 1 }, { unique: true });

module.exports = mongoose.model('Queue', queueSchema);
