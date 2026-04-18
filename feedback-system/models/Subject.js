const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Subject name is required'],
    trim: true
  },
  code: {
    type: String,
    unique: true,
    uppercase: true,
    trim: true,
    default: null
  },
  department: {
    type: String,
    required: true,
    trim: true
  },
  faculty: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  year:     { type: Number, min: 1, max: 5, default: 1 },
  semester: { type: Number, min: 1, max: 10, default: 1 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

// Auto-generate a unique code before saving if not provided
subjectSchema.pre('save', async function (next) {
  if (!this.code) {
    // Generate code: first 3 letters of name + random 4 digits
    const prefix = this.name.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'SUB';
    const rand   = Math.floor(1000 + Math.random() * 9000);
    this.code    = prefix + rand;
  }
  next();
});

module.exports = mongoose.model('Subject', subjectSchema);
