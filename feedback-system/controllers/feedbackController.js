const Feedback = require('../models/Feedback');
const User = require('../models/User');
const Subject = require('../models/Subject');
const Alert = require('../models/Alert');
const { analyzeSentiment, generateSuggestions, detectSpam, calculateTrend } = require('../services/sentimentService');
const pdfkit = require('pdfkit');

// GET /student/feedback - Show feedback form
exports.getFeedbackForm = async (req, res) => {
  try {
    const faculties = await User.find({ role: 'faculty', isActive: true })
      .select('name department subjects designation');

    // Sync: ensure every faculty subject name exists in Subject collection
    for (const fac of faculties) {
      if (fac.subjects && fac.subjects.length > 0) {
        for (const subName of fac.subjects) {
          const exists = await Subject.findOne({
            name:    { $regex: new RegExp('^' + subName + '$', 'i') },
            faculty: fac._id
          });
          if (!exists) {
            try {
              await Subject.create({
                name:       subName,
                department: fac.department || 'General',
                faculty:    fac._id,
                isActive:   true
              });
            } catch (e) { /* skip duplicate code collisions */ }
          }
        }
      }
    }

    const subjects = await Subject.find({ isActive: true })
      .populate('faculty', 'name department')
      .sort({ name: 1 });

    // Build map: facultyId -> [{_id, name, code}] for client-side dropdown filtering
    const rawMap = {};
    subjects.forEach(s => {
      const fid = s.faculty ? s.faculty._id.toString() : null;
      if (fid) {
        if (!rawMap[fid]) rawMap[fid] = [];
        rawMap[fid].push({ _id: s._id.toString(), name: s.name, code: s.code || '' });
      }
    });

    res.render('student/feedback-form', {
      title:              'Submit Feedback',
      subjects,
      faculties,
      facultySubjectsMap: JSON.stringify(rawMap),
      user:               req.user,
      error:              req.query.error   || null,
      success:            req.query.success || null
    });
  } catch (err) {
    console.error(err);
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};

// GET /student/subjects/:facultyId — AJAX endpoint: get subjects for a faculty
exports.getSubjectsByFaculty = async (req, res) => {
  try {
    const facultyId = req.params.facultyId;
    const faculty   = await User.findById(facultyId).select('subjects department name');
    if (!faculty) return res.json({ success: false, subjects: [] });

    // Sync subjects from User.subjects array into Subject collection
    if (faculty.subjects && faculty.subjects.length > 0) {
      for (const subName of faculty.subjects) {
        const exists = await Subject.findOne({
          name:    { $regex: new RegExp('^' + subName + '$', 'i') },
          faculty: facultyId
        });
        if (!exists) {
          try {
            await Subject.create({
              name:       subName,
              department: faculty.department || 'General',
              faculty:    facultyId,
              isActive:   true
            });
          } catch (e) { /* skip */ }
        }
      }
    }

    const subjects = await Subject.find({ faculty: facultyId, isActive: true }).sort({ name: 1 });
    res.json({
      success:  true,
      subjects: subjects.map(s => ({ _id: s._id.toString(), name: s.name, code: s.code || '' }))
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message, subjects: [] });
  }
};

// POST /student/feedback - Submit feedback
exports.submitFeedback = async (req, res) => {
  try {
    const { facultyId, subjectId, subjectKnowledge, teachingQuality, communication, labSupport, overallRating, comment, isAnonymous, language, voiceTranscript } = req.body;

    if (!facultyId || !subjectId) {
      return res.redirect('/student/feedback?error=Faculty+and+subject+are+required');
    }

    const faculty = await User.findById(facultyId);
    const subject = await Subject.findById(subjectId);
    if (!faculty || !subject) {
      return res.redirect('/student/feedback?error=Invalid+faculty+or+subject');
    }

    // Check for previous feedback for same faculty+subject in current semester
    const existing = await Feedback.findOne({
      student: req.user._id,
      faculty: facultyId,
      subject: subjectId,
      createdAt: { $gte: new Date(new Date().setMonth(new Date().getMonth() - 6)) }
    });

    if (existing) {
      return res.redirect('/student/dashboard?error=You+already+submitted+feedback+for+this+faculty');
    }

    const ratings = {
      subjectKnowledge: parseInt(subjectKnowledge) || 3,
      teachingQuality: parseInt(teachingQuality) || 3,
      communication: parseInt(communication) || 3,
      labSupport: parseInt(labSupport) || 3,
      overallRating: parseInt(overallRating) || 3
    };

    // Merge written comment with voice transcript for analysis
    const combinedText = [comment || '', voiceTranscript || ''].filter(Boolean).join(' ').trim();

    // AI Sentiment Analysis on combined text
    const sentiment = analyzeSentiment(combinedText);

    // Smart Suggestions
    const suggestions = generateSuggestions(ratings, faculty.name);

    // Spam detection
    const prevFeedbacks = await Feedback.find({ student: req.user._id }).select('comment').limit(10);
    const spamScore = detectSpam(comment || '', prevFeedbacks);

    // Handle file uploads
    const files = (req.files || []).map(f => ({
      filename: f.filename,
      originalName: f.originalname,
      mimetype: f.mimetype,
      size: f.size,
      path: `/uploads/${f.filename}`
    }));

    // Voice note
    const voiceNote = req.file?.fieldname === 'voiceNote' ? `/uploads/${req.file.filename}` : '';

    const feedback = await Feedback.create({
      student: req.user._id,
      faculty: facultyId,
      subject: subjectId,
      subjectName: subject.name,
      department: faculty.department || req.user.department,
      ratings,
      comment: comment?.trim() || '',
      voiceNote: '',
      voiceTranscript: voiceTranscript?.trim() || '',
      files,
      isAnonymous: isAnonymous === 'true' || isAnonymous === true,
      sentiment,
      suggestions,
      spamScore,
      isSpam: spamScore > 0.7,
      language: language || 'en'
    });

    // Update student feedback count and badges
    await updateStudentBadges(req.user._id);

    // Early warning check
    await checkAndCreateAlert(facultyId, faculty.name);

    res.redirect('/student/dashboard?success=Feedback+submitted+successfully');
  } catch (err) {
    console.error(err);
    res.redirect(`/student/feedback?error=${encodeURIComponent(err.message)}`);
  }
};

// GET /student/feedback/:id/edit
exports.getEditFeedback = async (req, res) => {
  try {
    const feedback = await Feedback.findOne({ _id: req.params.id, student: req.user._id })
      .populate('faculty', 'name department')
      .populate('subject', 'name code');

    if (!feedback) return res.redirect('/student/dashboard?error=Feedback+not+found');
    if (!feedback.canEdit) return res.redirect('/student/dashboard?error=Edit+deadline+has+passed');

    const subjects = await Subject.find({ isActive: true });
    const faculties = await User.find({ role: 'faculty', isActive: true }).select('name department');

    res.render('student/edit-feedback', {
      title: 'Edit Feedback',
      feedback,
      subjects,
      faculties,
      user: req.user,
      error: null
    });
  } catch (err) {
    res.redirect('/student/dashboard?error=' + encodeURIComponent(err.message));
  }
};

// PUT /student/feedback/:id
exports.updateFeedback = async (req, res) => {
  try {
    const feedback = await Feedback.findOne({ _id: req.params.id, student: req.user._id });
    if (!feedback) return res.redirect('/student/dashboard?error=Feedback+not+found');
    if (!feedback.canEdit) return res.redirect('/student/dashboard?error=Edit+deadline+has+passed');

    const { subjectKnowledge, teachingQuality, communication, labSupport, overallRating, comment } = req.body;
    const ratings = {
      subjectKnowledge: parseInt(subjectKnowledge) || feedback.ratings.subjectKnowledge,
      teachingQuality: parseInt(teachingQuality) || feedback.ratings.teachingQuality,
      communication: parseInt(communication) || feedback.ratings.communication,
      labSupport: parseInt(labSupport) || feedback.ratings.labSupport,
      overallRating: parseInt(overallRating) || feedback.ratings.overallRating
    };

    feedback.ratings = ratings;
    feedback.comment = comment?.trim() || '';
    feedback.sentiment = analyzeSentiment(comment || '');

    const faculty = await User.findById(feedback.faculty);
    feedback.suggestions = generateSuggestions(ratings, faculty?.name || 'Faculty');

    await feedback.save();
    res.redirect('/student/dashboard?success=Feedback+updated+successfully');
  } catch (err) {
    res.redirect('/student/dashboard?error=' + encodeURIComponent(err.message));
  }
};

// Helper: update badges based on feedback count
async function updateStudentBadges(studentId) {
  const count = await Feedback.countDocuments({ student: studentId });
  const user = await User.findById(studentId);
  if (!user) return;

  user.feedbackCount = count;
  const currentBadgeNames = user.badges.map(b => b.name);

  if (count >= 1 && !currentBadgeNames.includes('Active Reviewer')) {
    user.badges.push({ name: 'Active Reviewer', icon: '⭐' });
  }
  if (count >= 5 && !currentBadgeNames.includes('Top Contributor')) {
    user.badges.push({ name: 'Top Contributor', icon: '🏆' });
  }
  if (count >= 10 && !currentBadgeNames.includes('Feedback Champion')) {
    user.badges.push({ name: 'Feedback Champion', icon: '🎖️' });
  }
  await user.save({ validateBeforeSave: false });
}

// Helper: check ratings and create early warning alert
async function checkAndCreateAlert(facultyId, facultyName) {
  const threshold = parseFloat(process.env.ALERT_RATING_THRESHOLD) || 2.5;
  const recentFeedbacks = await Feedback.find({ faculty: facultyId })
    .sort({ createdAt: -1 })
    .limit(5);

  if (recentFeedbacks.length < 3) return;

  const avgRating = recentFeedbacks.reduce((sum, f) => sum + f.averageRating, 0) / recentFeedbacks.length;

  if (avgRating <= threshold) {
    await Alert.create({
      type: 'low_rating',
      faculty: facultyId,
      message: `⚠️ Early Warning: ${facultyName}'s average rating has dropped to ${avgRating.toFixed(2)} (threshold: ${threshold})`,
      threshold,
      currentValue: avgRating
    });
  }
}

// GET /admin/feedback - All feedbacks with filters
exports.getAllFeedback = async (req, res) => {
  try {
    const { page = 1, limit = 20, department, faculty, approved, search } = req.query;
    const query = {};

    if (department) query.department = department;
    if (faculty) query.faculty = faculty;
    if (approved !== undefined) query.isApproved = approved === 'true';
    if (search) query.comment = { $regex: search, $options: 'i' };

    const total = await Feedback.countDocuments(query);
    const feedbacks = await Feedback.find(query)
      .populate('student', 'name email rollNumber')
      .populate('faculty', 'name department')
      .populate('subject', 'name code')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    if (req.xhr || req.headers.accept?.includes('application/json')) {
      return res.json({ success: true, feedbacks, total, page, pages: Math.ceil(total / limit) });
    }

    res.render('admin/feedbacks', {
      title: 'All Feedbacks',
      feedbacks,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / limit),
      user: req.user,
      query: req.query
    });
  } catch (err) {
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};

// POST /admin/feedback/:id/approve
exports.approveFeedback = async (req, res) => {
  try {
    const feedback = await Feedback.findByIdAndUpdate(
      req.params.id,
      { isApproved: true, approvedBy: req.user._id, approvedAt: new Date() },
      { new: true }
    );
    if (!feedback) return res.json({ success: false, message: 'Feedback not found' });
    res.json({ success: true, message: 'Feedback approved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /faculty/feedback - Faculty's own feedback
exports.getFacultyFeedback = async (req, res) => {
  try {
    const feedbacks = await Feedback.find({ faculty: req.user._id, isApproved: true })
      .populate('subject', 'name code')
      .sort({ createdAt: -1 });

    // Calculate averages
    const avgRatings = calculateAverages(feedbacks);
    const trend = calculateTrend(feedbacks);
    const sentimentStats = getSentimentStats(feedbacks);
    const anonymousPercent = feedbacks.length
      ? Math.round((feedbacks.filter(f => f.isAnonymous).length / feedbacks.length) * 100)
      : 0;

    // Monthly trend data for chart
    const trendData = getMonthlyTrend(feedbacks);

    res.render('faculty/feedback', {
      title: 'My Feedback',
      feedbacks,
      avgRatings,
      trend,
      sentimentStats,
      anonymousPercent,
      trendData: JSON.stringify(trendData),
      user: req.user
    });
  } catch (err) {
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};

// GET analytics data API
exports.getAnalytics = async (req, res) => {
  try {
    const { facultyId } = req.query;
    const query = facultyId ? { faculty: facultyId } : {};

    const feedbacks = await Feedback.find({ ...query, isApproved: true })
      .populate('faculty', 'name department')
      .populate('subject', 'name code');

    const analytics = {
      totalFeedback: feedbacks.length,
      avgRatings: calculateAverages(feedbacks),
      sentimentStats: getSentimentStats(feedbacks),
      subjectHeatmap: getSubjectHeatmap(feedbacks),
      facultyRankings: await getFacultyRankings(),
      monthlyTrend: getMonthlyTrend(feedbacks)
    };

    res.json({ success: true, analytics });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Helper functions
function calculateAverages(feedbacks) {
  if (!feedbacks.length) return { overall: 0, subjectKnowledge: 0, teachingQuality: 0, communication: 0, labSupport: 0, overallRating: 0 };

  const keys = ['subjectKnowledge', 'teachingQuality', 'communication', 'labSupport', 'overallRating'];
  const result = { overall: 0 };

  keys.forEach(key => {
    result[key] = parseFloat((feedbacks.reduce((sum, f) => sum + (f.ratings[key] || 0), 0) / feedbacks.length).toFixed(2));
  });

  result.overall = parseFloat((feedbacks.reduce((sum, f) => sum + f.averageRating, 0) / feedbacks.length).toFixed(2));
  return result;
}

function getSentimentStats(feedbacks) {
  if (!feedbacks.length) return { positive: 0, neutral: 0, negative: 0 };
  const total = feedbacks.length;
  const counts = { positive: 0, neutral: 0, negative: 0 };
  feedbacks.forEach(f => counts[f.sentiment?.label || 'neutral']++);
  return {
    positive: Math.round((counts.positive / total) * 100),
    neutral: Math.round((counts.neutral / total) * 100),
    negative: Math.round((counts.negative / total) * 100),
    counts
  };
}

function getSubjectHeatmap(feedbacks) {
  const subjectMap = {};
  feedbacks.forEach(f => {
    if (!subjectMap[f.subjectName]) {
      subjectMap[f.subjectName] = { total: 0, count: 0 };
    }
    subjectMap[f.subjectName].total += f.averageRating;
    subjectMap[f.subjectName].count++;
  });

  return Object.entries(subjectMap).map(([name, data]) => ({
    name,
    avg: parseFloat((data.total / data.count).toFixed(2)),
    count: data.count
  })).sort((a, b) => a.avg - b.avg);
}

async function getFacultyRankings() {
  const result = await Feedback.aggregate([
    { $match: { isApproved: true } },
    { $group: { _id: '$faculty', avgRating: { $avg: '$averageRating' }, count: { $sum: 1 } } },
    { $sort: { avgRating: -1 } },
    { $limit: 10 },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'faculty' } },
    { $unwind: '$faculty' },
    { $project: { name: '$faculty.name', department: '$faculty.department', avgRating: 1, count: 1 } }
  ]);
  return result;
}

function getMonthlyTrend(feedbacks) {
  const months = {};
  feedbacks.forEach(f => {
    const key = new Date(f.createdAt).toISOString().slice(0, 7); // YYYY-MM
    if (!months[key]) months[key] = { total: 0, count: 0 };
    months[key].total += f.averageRating;
    months[key].count++;
  });

  return Object.entries(months)
    .map(([month, data]) => ({ month, avg: parseFloat((data.total / data.count).toFixed(2)), count: data.count }))
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-12); // Last 12 months
}

module.exports = exports;
