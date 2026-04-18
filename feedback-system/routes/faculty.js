const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const faculty = require('../controllers/facultyController');
const feedback = require('../controllers/feedbackController');

router.use(protect, authorize('faculty'));

router.get('/dashboard', faculty.getDashboard);
router.get('/feedback', feedback.getFacultyFeedback);
router.get('/analytics', feedback.getAnalytics);

module.exports = router;
