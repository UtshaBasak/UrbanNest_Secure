import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema({
  tenant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  property: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Property',
    required: true
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  totalAmount: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'cancelled', 'completed'],
    default: 'pending'
  },
  message: {
    type: String,
    maxlength: 500
  },
  rejectionReason: {
    type: String,
    maxlength: 500
  }
}, {
  timestamps: true
});

// Validate date range
bookingSchema.pre('validate', function () {
  // Ensure end strictly after start
  if (this.startDate >= this.endDate) {
    throw new Error('End date must be after start date');
  }

  // The past-date rule only applies when the start date is being set; later
  // saves (approve, cancel, leave requests) happen after the stay has begun.
  if (!this.isNew && !this.isModified('startDate')) return;

  // Allow same-day bookings by comparing date-only (truncate time)
  const startDay = new Date(this.startDate);
  startDay.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (startDay < today) {
    throw new Error('Start date cannot be in the past');
  }
});

// One open request per tenant and property, also when requests arrive together
bookingSchema.index(
  { tenant: 1, property: 1 },
  { name: 'one_pending_request', unique: true, partialFilterExpression: { status: 'pending' } }
);

bookingSchema.index({ tenant: 1, createdAt: -1 });
bookingSchema.index({ property: 1, status: 1, startDate: 1 });

export default mongoose.model('Booking', bookingSchema);