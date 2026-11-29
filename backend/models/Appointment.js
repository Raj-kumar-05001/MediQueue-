const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema(
  {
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
    appointmentDate: {
      type: Date,
      required: [true, 'Appointment date is required'],
    },
    startTime: {
      type: String,
      trim: true,
      required: [
        function () {
          return this.appointmentType === 'scheduled';
        },
        'Start time is required for scheduled appointments',
      ],
    },
    endTime: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: {
        values: [
          'pending',
          'confirmed',
          'checked-in',
          'in-queue',
          'in-progress',
          'completed',
          'cancelled',
          'no-show',
        ],
        message: '{VALUE} is not a valid appointment status',
      },
      default: 'pending',
    },
    appointmentType: {
      type: String,
      enum: ['scheduled', 'walk-in'],
      default: 'scheduled',
    },
    tokenNumber: {
      type: Number,
      min: [1, 'Token number must be positive'],
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [500, 'Reason cannot exceed 500 characters'],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [2000, 'Notes cannot exceed 2000 characters'],
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Cancellation reason cannot exceed 500 characters'],
    },
    rescheduledFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
    referenceNumber: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'completed', 'paid', 'refunded', 'not-required'],
      default: 'pending',
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for doctor daily schedule views and patient booking history
appointmentSchema.index({ doctorId: 1, appointmentDate: 1, status: 1 });
appointmentSchema.index({ patientId: 1, appointmentDate: 1 });
// Prevent concurrent double-booking for the same doctor, date, and start time
appointmentSchema.index(
  { doctorId: 1, appointmentDate: 1, startTime: 1 },
  {
    unique: true,
    partialFilterExpression: {
      appointmentType: 'scheduled',
      status: { $in: ['pending', 'confirmed', 'checked-in', 'in-queue', 'in-progress'] },
    },
  }
);

module.exports = mongoose.model('Appointment', appointmentSchema);
