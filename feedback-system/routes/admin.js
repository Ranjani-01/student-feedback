const express  = require('express');
const router   = express.Router();
const { protect, authorize } = require('../middleware/auth');
const admin    = require('../controllers/adminController');
const feedback = require('../controllers/feedbackController');

router.use(protect, authorize('admin'));

// Dashboard
router.get('/dashboard', admin.getDashboard);

// Users
router.get('/users',        admin.getUsers);
router.post('/users',       admin.createUser);
router.post('/users/:id',   admin.updateUser);
router.delete('/users/:id', admin.deleteUser);

// Subjects
router.get('/subjects',        admin.getSubjects);
router.post('/subjects',       admin.createSubject);
router.delete('/subjects/:id', admin.deleteSubject);

// Feedbacks
router.get('/feedbacks',               feedback.getAllFeedback);
router.post('/feedbacks/:id/approve',  feedback.approveFeedback);

// Analytics
router.get('/analytics', admin.getAnalytics);

// Reports — NEW: reports page + download
router.get('/reports',          admin.getReportsPage);
router.get('/reports/download', admin.downloadReport);

// Alerts
router.get('/alerts',          admin.getAlerts);
router.post('/alerts/:id/read', admin.markAlertRead);

// Faculty comparison
router.get('/compare-faculty', admin.compareFaculty);

module.exports = router;
