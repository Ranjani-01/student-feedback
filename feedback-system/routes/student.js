const express  = require('express');
const router   = express.Router();
const { protect, authorize } = require('../middleware/auth');
const student  = require('../controllers/studentController');
const feedback = require('../controllers/feedbackController');
const upload   = require('../middleware/upload');

router.use(protect, authorize('student'));

router.get('/dashboard',  student.getDashboard);
router.get('/profile',    student.getProfile);
router.post('/profile',   student.updateProfile);

// Feedback
router.get('/feedback',                    feedback.getFeedbackForm);
router.post('/feedback',                   upload.array('files', 3), feedback.submitFeedback);
router.get('/feedback/:id/edit',           feedback.getEditFeedback);
router.post('/feedback/:id/edit',          upload.array('files', 3), feedback.updateFeedback);

// AJAX: get subjects for a specific faculty (used by dropdown filter)
router.get('/subjects/:facultyId',         feedback.getSubjectsByFaculty);

module.exports = router;
