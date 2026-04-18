const mongoose = require('mongoose');

const feedbackSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  faculty: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  subject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subject',
    required: true
  },
  subjectName: { type: String, required: true },
  department:  { type: String, required: true },

  // ── Ratings (1–5) ──
  ratings: {
    subjectKnowledge: { type: Number, min: 1, max: 5, required: true },
    teachingQuality:  { type: Number, min: 1, max: 5, required: true },
    communication:    { type: Number, min: 1, max: 5, required: true },
    labSupport:       { type: Number, min: 1, max: 5, default: 3 },
    overallRating:    { type: Number, min: 1, max: 5, required: true }
  },
  averageRating: { type: Number, default: 0 },

  comment: {
    type: String,
    maxlength: [2000, 'Comment cannot exceed 2000 characters'],
    default: ''
  },

  // ── Voice feedback ──
  voiceNote: { type: String, default: '' },

  // ── File attachments ──
  files: [{
    filename:     String,
    originalName: String,
    mimetype:     String,
    size:         Number,
    path:         String,
    uploadedAt:   { type: Date, default: Date.now }
  }],

  // ── Anonymous submission ──
  isAnonymous: { type: Boolean, default: false },

  // ── AI Sentiment Analysis ──
  sentiment: {
    label: {
      type: String,
      enum: ['positive', 'neutral', 'negative'],
      default: 'neutral'
    },
    score:    { type: Number, default: 0.5 }, // 0–1
    keywords: [String]
  },

  // ── Smart Suggestions ──
  suggestions: [{ type: String }],

  // ── Spam Detection ──
  spamScore: { type: Number, default: 0 }, // 0–1
  isSpam:    { type: Boolean, default: false },

  // ── Admin Approval ──
  // Changed default: false → true so feedback is immediately
  // visible on the Faculty dashboard without manual admin approval.
  isApproved: { type: Boolean, default: true },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  approvedAt: { type: Date, default: null },

  // ── Edit deadline (48 hours after submission) ──
  editDeadline: { type: Date },
  isEditable:   { type: Boolean, default: true },

  // ── Emotion emoji based on average rating ──
  emotion: { type: String, default: '😐' },

  // ── Language ──
  language: { type: String, enum: ['en', 'ta'], default: 'en' }

}, { timestamps: true });

// ── Pre-save: auto-calculate averageRating, emotion, editDeadline ──
feedbackSchema.pre('save', function (next) {
  const r    = this.ratings;
  const vals = [
    r.subjectKnowledge,
    r.teachingQuality,
    r.communication,
    r.labSupport,
    r.overallRating
  ];

  // Average rating
  this.averageRating = parseFloat(
    (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)
  );

  // Emotion indicator
  if      (this.averageRating >= 4.5) this.emotion = '🤩';
  else if (this.averageRating >= 4)   this.emotion = '😊';
  else if (this.averageRating >= 3)   this.emotion = '😐';
  else if (this.averageRating >= 2)   this.emotion = '😕';
  else                                this.emotion = '😞';

  // Set edit deadline only on first save
  if (this.isNew) {
    const hours = parseInt(process.env.FEEDBACK_EDIT_DEADLINE_HOURS) || 48;
    this.editDeadline = new Date(Date.now() + hours * 60 * 60 * 1000);

    // Auto-stamp approvedAt since isApproved defaults to true
    if (this.isApproved && !this.approvedAt) {
      this.approvedAt = new Date();
    }
  }

  // Lock editing after deadline
  if (this.editDeadline && new Date() > this.editDeadline) {
    this.isEditable = false;
  }

  next();
});

// ── Virtual: can the student still edit this feedback? ──
feedbackSchema.virtual('canEdit').get(function () {
  return this.isEditable && new Date() < this.editDeadline;
});

feedbackSchema.set('toJSON',   { virtuals: true });
feedbackSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Feedback', feedbackSchema);
