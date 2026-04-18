const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['low_rating', 'spam_detected', 'high_feedback', 'performance_drop'],
    required: true
  },
  faculty: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  message: { type: String, required: true },
  threshold: { type: Number, default: null },
  currentValue: { type: Number, default: null },
  isRead: { type: Boolean, default: false },
  readBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, { timestamps: true });

module.exports = mongoose.model('Alert', alertSchema);
