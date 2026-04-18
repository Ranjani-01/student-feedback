const User = require('../models/User');
const Feedback = require('../models/Feedback');

// GET /student/dashboard
exports.getDashboard = async (req, res) => {
  try {
    const feedbacks = await Feedback.find({ student: req.user._id })
      .populate('faculty', 'name department')
      .populate('subject', 'name code')
      .sort({ createdAt: -1 });

    const avgGiven = feedbacks.length
      ? parseFloat((feedbacks.reduce((s, f) => s + f.averageRating, 0) / feedbacks.length).toFixed(1))
      : 0;

    res.render('student/dashboard', {
      title: 'Student Dashboard',
      user: req.user,
      feedbacks,
      stats: { total: feedbacks.length, avgGiven },
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};

// GET /student/profile
exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    res.render('student/profile', {
      title: 'My Profile',
      user,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};

// POST /student/profile
exports.updateProfile = async (req, res) => {
  try {
    const { name, department, rollNumber, year } = req.body;
    await User.findByIdAndUpdate(req.user._id,
      { name, department, rollNumber, year: parseInt(year) || null },
      { runValidators: true }
    );
    res.redirect('/student/profile?success=Profile+updated+successfully');
  } catch (err) {
    res.redirect('/student/profile?error=' + encodeURIComponent(err.message));
  }
};
