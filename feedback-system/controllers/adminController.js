const User = require('../models/User');
const Feedback = require('../models/Feedback');
const Subject = require('../models/Subject');
const Department = require('../models/Department');
const Alert = require('../models/Alert');
const { calculateTrend } = require('../services/sentimentService');
const PDFDocument = require('pdfkit');

// GET /admin/dashboard
exports.getDashboard = async (req, res) => {
  try {
    const [totalStudents, totalFaculty, totalFeedback, pendingApproval, unreadAlerts] = await Promise.all([
      User.countDocuments({ role: 'student', isActive: true }),
      User.countDocuments({ role: 'faculty', isActive: true }),
      Feedback.countDocuments(),
      Feedback.countDocuments({ isApproved: false, isSpam: false }),
      Alert.countDocuments({ isRead: false })
    ]);

    const recentFeedback = await Feedback.find()
      .populate('student', 'name email')
      .populate('faculty', 'name department')
      .populate('subject', 'name')
      .sort({ createdAt: -1 })
      .limit(8);

    // Average rating overall
    const ratingAgg = await Feedback.aggregate([
      { $match: { isApproved: true } },
      { $group: { _id: null, avgRating: { $avg: '$averageRating' }, count: { $sum: 1 } } }
    ]);
    const overallAvg = ratingAgg[0]?.avgRating?.toFixed(2) || 0;

    // Faculty rankings
    const topFaculty = await Feedback.aggregate([
      { $match: { isApproved: true } },
      { $group: { _id: '$faculty', avgRating: { $avg: '$averageRating' }, count: { $sum: 1 } } },
      { $sort: { avgRating: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'faculty' } },
      { $unwind: '$faculty' },
      { $project: { name: '$faculty.name', department: '$faculty.department', avgRating: { $round: ['$avgRating', 2] }, count: 1 } }
    ]);

    const needsImprovement = await Feedback.aggregate([
      { $match: { isApproved: true } },
      { $group: { _id: '$faculty', avgRating: { $avg: '$averageRating' }, count: { $sum: 1 } } },
      { $match: { avgRating: { $lt: 3 }, count: { $gte: 2 } } },
      { $sort: { avgRating: 1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'faculty' } },
      { $unwind: '$faculty' },
      { $project: { name: '$faculty.name', department: '$faculty.department', avgRating: { $round: ['$avgRating', 2] }, count: 1 } }
    ]);

    // Sentiment overview
    const sentimentAgg = await Feedback.aggregate([
      { $group: { _id: '$sentiment.label', count: { $sum: 1 } } }
    ]);
    const sentimentMap = { positive: 0, neutral: 0, negative: 0 };
    sentimentAgg.forEach(s => { if (s._id) sentimentMap[s._id] = s.count; });

    // Department performance
    const deptPerformance = await Feedback.aggregate([
      { $match: { isApproved: true } },
      { $group: { _id: '$department', avgRating: { $avg: '$averageRating' }, count: { $sum: 1 } } },
      { $sort: { avgRating: -1 } }
    ]);

    // Monthly feedback trend for chart
    const monthlyTrend = await Feedback.aggregate([
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 }, avg: { $avg: '$averageRating' } } },
      { $sort: { _id: 1 } },
      { $limit: 12 }
    ]);

    const alerts = await Alert.find({ isRead: false })
      .populate('faculty', 'name')
      .sort({ createdAt: -1 })
      .limit(5);

    res.render('admin/dashboard', {
      title: 'Admin Dashboard',
      user: req.user,
      stats: { totalStudents, totalFaculty, totalFeedback, pendingApproval, overallAvg, unreadAlerts },
      recentFeedback,
      topFaculty,
      needsImprovement,
      sentimentMap,
      deptPerformance,
      monthlyTrend: JSON.stringify(monthlyTrend),
      alerts,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};

// ==================== USER MANAGEMENT ====================
exports.getUsers = async (req, res) => {
  try {
    const { role, department, search, page = 1 } = req.query;
    const limit = 15;
    const query = {};
    if (role) query.role = role;
    if (department) query.department = department;
    if (search) query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];

    const total = await User.countDocuments(query);
    const users = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    const departments = await Feedback.distinct('department');

    res.render('admin/users', {
      title: 'Manage Users',
      user: req.user,
      users,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / limit),
      departments,
      query: req.query,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};

exports.createUser = async (req, res) => {
  try {
    const { name, email, password, role, department, rollNumber, year, subjects, designation } = req.body;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.redirect('/admin/users?error=Email+already+exists');

    const userData = { name, email, password, role, department, rollNumber, designation };
    if (year) userData.year = parseInt(year);
    if (subjects) userData.subjects = subjects.split(',').map(s => s.trim()).filter(Boolean);

    await User.create(userData);
    res.redirect('/admin/users?success=User+created+successfully');
  } catch (err) {
    res.redirect('/admin/users?error=' + encodeURIComponent(err.message));
  }
};

exports.updateUser = async (req, res) => {
  try {
    const { name, email, department, role, isActive, rollNumber, year, subjects, designation } = req.body;
    const updateData = { name, email, department, role, rollNumber, designation };
    updateData.isActive = isActive === 'true';
    if (year) updateData.year = parseInt(year);
    if (subjects) updateData.subjects = subjects.split(',').map(s => s.trim()).filter(Boolean);

    await User.findByIdAndUpdate(req.params.id, updateData, { runValidators: true });
    res.redirect('/admin/users?success=User+updated+successfully');
  } catch (err) {
    res.redirect('/admin/users?error=' + encodeURIComponent(err.message));
  }
};

exports.deleteUser = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ success: true, message: 'User deactivated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==================== SUBJECT MANAGEMENT ====================
exports.getSubjects = async (req, res) => {
  try {
    const subjects = await Subject.find().populate('faculty', 'name').sort({ createdAt: -1 });
    const faculties = await User.find({ role: 'faculty', isActive: true }).select('name department');
    res.render('admin/subjects', { title: 'Manage Subjects', user: req.user, subjects, faculties, success: req.query.success || null, error: req.query.error || null });
  } catch (err) {
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};

exports.createSubject = async (req, res) => {
  try {
    const { name, code, department, faculty, year, semester } = req.body;
    await Subject.create({ name, code, department, faculty: faculty || null, year: parseInt(year), semester: parseInt(semester) });
    res.redirect('/admin/subjects?success=Subject+created');
  } catch (err) {
    res.redirect('/admin/subjects?error=' + encodeURIComponent(err.message));
  }
};

exports.deleteSubject = async (req, res) => {
  try {
    await Subject.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==================== ANALYTICS ====================
exports.getAnalytics = async (req, res) => {
  try {
    const facultyStats = await Feedback.aggregate([
      { $match: { isApproved: true } },
      { $group: { _id: '$faculty', avgRating: { $avg: '$averageRating' }, count: { $sum: 1 }, avgTeaching: { $avg: '$ratings.teachingQuality' }, avgComm: { $avg: '$ratings.communication' } } },
      { $sort: { avgRating: -1 } },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'faculty' } },
      { $unwind: '$faculty' },
      { $project: { name: '$faculty.name', department: '$faculty.department', avgRating: { $round: ['$avgRating', 2] }, avgTeaching: { $round: ['$avgTeaching', 2] }, avgComm: { $round: ['$avgComm', 2] }, count: 1 } }
    ]);

    const deptStats = await Feedback.aggregate([
      { $match: { isApproved: true } },
      { $group: { _id: '$department', avgRating: { $avg: '$averageRating' }, count: { $sum: 1 } } },
      { $sort: { avgRating: -1 } }
    ]);

    const subjectHeatmap = await Feedback.aggregate([
      { $match: { isApproved: true } },
      { $group: { _id: '$subjectName', avgRating: { $avg: '$averageRating' }, count: { $sum: 1 } } },
      { $sort: { avgRating: 1 } }
    ]);

    const sentimentAgg = await Feedback.aggregate([
      { $group: { _id: '$sentiment.label', count: { $sum: 1 } } }
    ]);
    const sentimentMap = { positive: 0, neutral: 0, negative: 0 };
    sentimentAgg.forEach(s => { if (s._id) sentimentMap[s._id] = s.count; });

    const faculties = await User.find({ role: 'faculty', isActive: true }).select('name department');

    res.render('admin/analytics', {
      title: 'Analytics',
      user: req.user,
      facultyStats,
      deptStats,
      subjectHeatmap,
      sentimentMap,
      faculties,
      facultyStatsJSON: JSON.stringify(facultyStats),
      deptStatsJSON: JSON.stringify(deptStats),
      subjectHeatmapJSON: JSON.stringify(subjectHeatmap),
      sentimentJSON: JSON.stringify(sentimentMap)
    });
  } catch (err) {
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};

// ==================== PDF REPORT ====================
// ==================== PDF REPORTS ====================

/**
 * GET /admin/reports/download
 * Query params:
 *   type       = 'all' | 'student' | 'faculty'
 *   studentId  = ObjectId  (filter to one student's submitted feedbacks)
 *   facultyId  = ObjectId  (filter to feedbacks about one faculty)
 *   department = string
 */
exports.downloadReport = async (req, res) => {
  try {
    const { type = 'all', studentId, facultyId, department } = req.query;

    // Build query
    const query = {};
    if (studentId)  query.student    = studentId;
    if (facultyId)  query.faculty    = facultyId;
    if (department) query.department = department;

    const feedbacks = await Feedback.find(query)
      .populate('student', 'name rollNumber email department year')
      .populate('faculty', 'name department designation')
      .populate('subject', 'name code')
      .sort({ createdAt: -1 })
      .limit(1000);

    // Entity info for personalised report header
    let entityInfo = null;
    if (studentId) entityInfo = await User.findById(studentId).select('name email rollNumber department year');
    if (facultyId) entityInfo = await User.findById(facultyId).select('name email department designation');

    // Stats
    const total     = feedbacks.length;
    const avgRating = total ? (feedbacks.reduce((s, f) => s + (f.averageRating || 0), 0) / total).toFixed(2) : '0.00';
    const anonCount = feedbacks.filter(f => f.isAnonymous).length;
    const sentCounts = { positive: 0, neutral: 0, negative: 0 };
    feedbacks.forEach(f => { if (f.sentiment && f.sentiment.label) sentCounts[f.sentiment.label]++; });
    const safe = (n) => total ? (feedbacks.reduce((s, f) => s + ((f.ratings && f.ratings[n]) || 0), 0) / total).toFixed(2) : '0.00';
    const ratingAvgs = {
      subjectKnowledge: safe('subjectKnowledge'),
      teachingQuality:  safe('teachingQuality'),
      communication:    safe('communication'),
      labSupport:       safe('labSupport'),
    };

    // Filename
    const safeName = entityInfo ? entityInfo.name.replace(/[^a-z0-9]/gi, '_') : 'all';
    const reportType = studentId ? 'Student' : facultyId ? 'Faculty' : 'Full';
    const filename = 'SFMS_' + reportType + '_Report_' + safeName + '_' + Date.now() + '.pdf';

    // Create PDF with bufferPages:true so we can add page numbers at the end
    const doc = new PDFDocument({ margin: 50, size: 'A4', bufferPages: true });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename= + filename + ');
    doc.pipe(res);

    const W  = doc.page.width;
    const ML = 50;  // margin left
    const MR = 50;  // margin right
    const CW = W - ML - MR; // content width

    // =====================
    // PAGE 1 - SUMMARY
    // =====================

    // Header band
    doc.rect(0, 0, W, 88).fill('#1a1245');
    doc.font('Helvetica-Bold').fontSize(18).fillColor('#a89cff')
       .text('Student Feedback Management System', ML, 16, { align: 'center', width: CW });
    doc.font('Helvetica').fontSize(11).fillColor('#ffffff')
       .text(
         studentId ? 'Individual Student Report' : facultyId ? 'Individual Faculty Report' : 'Full System Feedback Report',
         ML, 44, { align: 'center', width: CW }
       );
    doc.fontSize(9).fillColor('#cccccc')
       .text('Generated: ' + new Date().toLocaleString(), ML, 66, { align: 'center', width: CW });

    doc.y = 106;

    // Entity profile box
    if (entityInfo) {
      const boxH = studentId ? 78 : 68;
      doc.rect(ML, doc.y, CW, boxH).fill('#f3f0ff').stroke('#c4b5fd');
      const bY = doc.y + 8;
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#4338ca')
         .text(studentId ? 'Student Profile' : 'Faculty Profile', ML + 10, bY);
      doc.font('Helvetica').fontSize(9).fillColor('#333333')
         .text('Name:       ' + entityInfo.name,       ML + 10, bY + 18)
         .text('Email:      ' + (entityInfo.email || 'N/A'), ML + 10, bY + 30)
         .text('Department: ' + (entityInfo.department || 'N/A'), ML + 10, bY + 42);
      if (studentId) {
        doc.text('Roll No:    ' + (entityInfo.rollNumber || 'N/A') + '    Year: ' + (entityInfo.year || 'N/A'), ML + 10, bY + 54);
      } else {
        doc.text('Designation: ' + (entityInfo.designation || 'N/A'), ML + 10, bY + 54);
      }
      doc.y += boxH + 12;
    }

    // Section: Summary Statistics
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#1a1245').text('Summary Statistics', ML, doc.y);
    doc.moveDown(0.5);

    const statsY = doc.y;
    const colW   = (CW - 12) / 4;
    const statBoxes = [
      { label: 'Total Feedbacks', value: String(total),     color: '#6C63FF' },
      { label: 'Avg Rating',      value: avgRating + '/5',  color: '#d97706' },
      { label: 'Anonymous',       value: String(anonCount), color: '#6b7280' },
      { label: 'Positive %',      value: total ? Math.round((sentCounts.positive / total) * 100) + '%' : '0%', color: '#059669' }
    ];
    statBoxes.forEach((b, i) => {
      const bx = ML + i * (colW + 4);
      doc.rect(bx, statsY, colW, 50).fill(b.color);
      doc.font('Helvetica-Bold').fontSize(20).fillColor('#ffffff')
         .text(b.value, bx + 2, statsY + 7, { width: colW - 4, align: 'center' });
      doc.font('Helvetica').fontSize(8).fillColor('#ffffff')
         .text(b.label, bx + 2, statsY + 32, { width: colW - 4, align: 'center' });
    });
    doc.y = statsY + 62;

    // Rating breakdown bars
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#1a1245').text('Rating Breakdown (Averages)', ML, doc.y);
    doc.moveDown(0.4);

    const barTrackW = CW - 140;
    [
      ['Subject Knowledge', ratingAvgs.subjectKnowledge],
      ['Teaching Quality',  ratingAvgs.teachingQuality],
      ['Communication',     ratingAvgs.communication],
      ['Lab Support',       ratingAvgs.labSupport],
    ].forEach(([lbl, val]) => {
      const pct  = Math.max(0, Math.min(parseFloat(val) / 5, 1));
      const fill = pct * barTrackW;
      const bY   = doc.y;
      doc.font('Helvetica').fontSize(9).fillColor('#555555').text(lbl, ML, bY, { width: 120 });
      doc.rect(ML + 124, bY + 1, barTrackW, 10).fill('#eeeeee');
      doc.rect(ML + 124, bY + 1, fill, 10)
         .fill(parseFloat(val) >= 4 ? '#22c55e' : parseFloat(val) >= 3 ? '#f59e0b' : '#ef4444');
      doc.font('Helvetica').fontSize(9).fillColor('#333333')
         .text(val + '/5', ML + 124 + barTrackW + 6, bY);
      doc.moveDown(0.65);
    });

    // Sentiment distribution
    doc.moveDown(0.2);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#1a1245').text('Sentiment Distribution', ML, doc.y);
    doc.moveDown(0.4);

    [
      ['Positive', sentCounts.positive, '#22c55e'],
      ['Neutral',  sentCounts.neutral,  '#9ca3af'],
      ['Negative', sentCounts.negative, '#ef4444']
    ].forEach(([lbl, cnt, clr]) => {
      const pct  = total ? cnt / total : 0;
      const fill = pct * barTrackW;
      const bY   = doc.y;
      doc.font('Helvetica').fontSize(9).fillColor('#555555').text(lbl, ML, bY, { width: 120 });
      doc.rect(ML + 124, bY + 1, barTrackW, 10).fill('#eeeeee');
      doc.rect(ML + 124, bY + 1, fill, 10).fill(clr);
      doc.font('Helvetica').fontSize(9).fillColor('#333333')
         .text(cnt + ' (' + Math.round(pct * 100) + '%)', ML + 124 + barTrackW + 6, bY);
      doc.moveDown(0.65);
    });

    // =====================
    // PAGE 2+ - DETAILS
    // =====================
    doc.addPage();

    // Details header band
    doc.rect(0, 0, W, 36).fill('#1a1245');
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#ffffff')
       .text('Feedback Details', ML, 10, { align: 'center', width: CW });
    doc.y = 46;

    if (total === 0) {
      doc.font('Helvetica').fontSize(12).fillColor('#888888')
         .text('No feedback records found for the selected filter.', ML, doc.y, { align: 'center', width: CW });
    } else {
      feedbacks.forEach((fb, idx) => {
        const rowH = (fb.voiceTranscript ? 110 : 96);
        if (doc.y + rowH > doc.page.height - 60) {
          doc.addPage();
          doc.y = 30;
        }

        const rowBg = idx % 2 === 0 ? '#f5f3ff' : '#ffffff';
        doc.rect(ML, doc.y, CW, rowH).fill(rowBg).stroke('#e2e8f0');

        const ry    = doc.y + 7;
        const iW    = CW - 80;  // inner width (leave room for badges on right)

        const studentName = fb.isAnonymous ? 'Anonymous Student' : (fb.student ? fb.student.name : 'N/A');
        const facultyName = fb.faculty ? fb.faculty.name : 'N/A';
        const subjectName = fb.subjectName || (fb.subject ? fb.subject.name : 'N/A');
        const dateStr     = new Date(fb.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

        // Row title
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#1a1245')
           .text('#' + (idx + 1) + '  ' + studentName + '  ->  ' + facultyName, ML + 6, ry, { width: iW });

        // Rating box (right)
        const rCol = (fb.averageRating || 0) >= 4 ? '#22c55e' : (fb.averageRating || 0) >= 3 ? '#f59e0b' : '#ef4444';
        doc.rect(W - MR - 68, ry - 2, 30, 16).fill(rCol);
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff')
           .text('★ ' + (fb.averageRating || '0'), W - MR - 66, ry + 2, { width: 26, align: 'center' });

        // Sentiment box
        const sCol = fb.sentiment && fb.sentiment.label === 'positive' ? '#22c55e'
                   : fb.sentiment && fb.sentiment.label === 'negative' ? '#ef4444' : '#9ca3af';
        doc.rect(W - MR - 34, ry - 2, 28, 16).fill(sCol);
        doc.font('Helvetica').fontSize(7).fillColor('#ffffff')
           .text(fb.sentiment ? fb.sentiment.label : 'neutral', W - MR - 32, ry + 3, { width: 24, align: 'center' });

        // Meta row
        const anon = fb.isAnonymous ? '[Anonymous]' : '[Named]';
        doc.font('Helvetica').fontSize(8).fillColor('#555555')
           .text(
             'Subject: ' + subjectName + '   Date: ' + dateStr + '   Dept: ' + (fb.department || 'N/A') + '   ' + anon,
             ML + 6, ry + 16, { width: CW - 12 }
           );

        // Individual ratings row
        const r = fb.ratings || {};
        doc.font('Helvetica').fontSize(8).fillColor('#666666')
           .text(
             'Knowledge: ' + (r.subjectKnowledge || '-') + '/5   ' +
             'Teaching: '  + (r.teachingQuality  || '-') + '/5   ' +
             'Communication: ' + (r.communication || '-') + '/5   ' +
             'Lab: '       + (r.labSupport       || '-') + '/5',
             ML + 6, ry + 30, { width: CW - 12 }
           );

        // Comment
        const rawComment  = fb.comment || '';
        const commentText = rawComment.length > 200 ? rawComment.slice(0, 200) + '...' : (rawComment || '(No written comment)');
        doc.font('Helvetica-Oblique').fontSize(8).fillColor('#888888')
           .text(' + commentText + ', ML + 6, ry + 44, { width: CW - 12 });
        doc.font('Helvetica');

        // Voice transcript
        if (fb.voiceTranscript) {
          const vt = fb.voiceTranscript.length > 150 ? fb.voiceTranscript.slice(0, 150) + '...' : fb.voiceTranscript;
          doc.font('Helvetica').fontSize(7).fillColor('#6C63FF')
             .text('[Voice Transcript] ' + vt, ML + 6, ry + 68, { width: CW - 12 });
        }

        // Suggestions
        if (fb.suggestions && fb.suggestions.length > 0) {
          const sug = fb.suggestions[0];
          const sugText = sug.length > 140 ? sug.slice(0, 140) + '...' : sug;
          doc.font('Helvetica').fontSize(7).fillColor('#d97706')
             .text('[Suggestion] ' + sugText, ML + 6, ry + (fb.voiceTranscript ? 80 : 68), { width: CW - 12 });
        }

        doc.y += rowH + 4;
      });
    }

    // Page numbers (requires bufferPages:true)
    const totalPages = doc.bufferedPageRange().count;
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(i);
      doc.font('Helvetica').fontSize(8).fillColor('#aaaaaa')
         .text(
           'SFMS Confidential Report   |   Page ' + (i + 1) + ' of ' + totalPages + '   |   ' + new Date().toLocaleDateString(),
           ML, doc.page.height - 28, { align: 'center', width: CW }
         );
    }

    doc.end();

  } catch (err) {
    console.error('PDF generation error:', err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Failed to generate PDF: ' + err.message });
    }
  }
};

// Alerts
exports.getAlerts = async (req, res) => {
  try {
    const alerts = await Alert.find().populate('faculty', 'name department').sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, alerts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.markAlertRead = async (req, res) => {
  try {
    await Alert.findByIdAndUpdate(req.params.id, { isRead: true, readBy: req.user._id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Faculty comparison
exports.compareFaculty = async (req, res) => {
  try {
    const { f1, f2 } = req.query;
    if (!f1 || !f2) return res.json({ success: false, message: 'Provide two faculty IDs' });

    const getStats = async (id) => {
      const feedbacks = await Feedback.find({ faculty: id, isApproved: true });
      if (!feedbacks.length) return null;
      const faculty = await User.findById(id).select('name department');
      const avg = (arr) => arr.length ? (arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(2) : 0;
      return {
        name: faculty?.name,
        department: faculty?.department,
        count: feedbacks.length,
        avgRating: avg(feedbacks.map(f => f.averageRating)),
        avgTeaching: avg(feedbacks.map(f => f.ratings.teachingQuality)),
        avgComm: avg(feedbacks.map(f => f.ratings.communication)),
        avgKnowledge: avg(feedbacks.map(f => f.ratings.subjectKnowledge)),
        avgLab: avg(feedbacks.map(f => f.ratings.labSupport)),
        trend: calculateTrend(feedbacks)
      };
    };

    const [stats1, stats2] = await Promise.all([getStats(f1), getStats(f2)]);
    res.json({ success: true, faculty1: stats1, faculty2: stats2 });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /admin/reports - Reports page with student/faculty selectors
exports.getReportsPage = async (req, res) => {
  try {
    const students   = await User.find({ role: 'student', isActive: true }).select('name email rollNumber department year').sort({ name: 1 });
    const faculties  = await User.find({ role: 'faculty', isActive: true }).select('name email department designation').sort({ name: 1 });
    const departments = await Feedback.distinct('department');

    res.render('admin/reports', {
      title: 'Download Reports',
      user: req.user,
      students,
      faculties,
      departments
    });
  } catch (err) {
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};
