const User = require('../models/User');
const Feedback = require('../models/Feedback');
const { calculateTrend } = require('../services/sentimentService');

// GET /faculty/dashboard
exports.getDashboard = async (req, res) => {
  try {
    const feedbacks = await Feedback.find({ faculty: req.user._id, isApproved: true })
      .populate('subject', 'name code')
      .sort({ createdAt: -1 });

    const avg = (arr) => arr.length ? parseFloat((arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(2)) : 0;

    const avgRating = avg(feedbacks.map(f => f.averageRating));
    const trend = calculateTrend(feedbacks);

    const sentimentCounts = { positive: 0, neutral: 0, negative: 0 };
    feedbacks.forEach(f => { if (f.sentiment?.label) sentimentCounts[f.sentiment.label]++; });
    const total = feedbacks.length;
    const sentimentPercent = {
      positive: total ? Math.round((sentimentCounts.positive / total) * 100) : 0,
      neutral: total ? Math.round((sentimentCounts.neutral / total) * 100) : 0,
      negative: total ? Math.round((sentimentCounts.negative / total) * 100) : 0
    };

    // Monthly trend for chart
    const months = {};
    feedbacks.forEach(f => {
      const key = new Date(f.createdAt).toISOString().slice(0, 7);
      if (!months[key]) months[key] = { total: 0, count: 0 };
      months[key].total += f.averageRating;
      months[key].count++;
    });
    const trendData = Object.entries(months)
      .map(([m, d]) => ({ month: m, avg: parseFloat((d.total / d.count).toFixed(2)) }))
      .sort((a, b) => a.month.localeCompare(b.month)).slice(-12);

    // Per-rating averages
    const ratingAvgs = {
      subjectKnowledge: avg(feedbacks.map(f => f.ratings.subjectKnowledge)),
      teachingQuality: avg(feedbacks.map(f => f.ratings.teachingQuality)),
      communication: avg(feedbacks.map(f => f.ratings.communication)),
      labSupport: avg(feedbacks.map(f => f.ratings.labSupport)),
      overallRating: avg(feedbacks.map(f => f.ratings.overallRating))
    };

    const anonymousPercent = total ? Math.round((feedbacks.filter(f => f.isAnonymous).length / total) * 100) : 0;

    const suggestions = [...new Set(feedbacks.flatMap(f => f.suggestions || []))].slice(0, 5);

    res.render('faculty/dashboard', {
      title: 'Faculty Dashboard',
      user: req.user,
      feedbacks: feedbacks.slice(0, 10),
      stats: { total, avgRating, trend, anonymousPercent },
      ratingAvgs,
      sentimentPercent,
      trendData: JSON.stringify(trendData),
      suggestions,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    res.render('error', { title: 'Error', message: err.message, user: req.user });
  }
};
