const User    = require('../models/User');
const Subject = require('../models/Subject');
const { generateToken } = require('../middleware/auth');

const ADMIN_REGISTER_CODE = process.env.ADMIN_REGISTER_CODE || 'SFMS@ADMIN2024';

// GET /auth/login
exports.getLogin = (req, res) => {
  if (req.user) {
    const map = { admin: '/admin/dashboard', faculty: '/faculty/dashboard', student: '/student/dashboard' };
    return res.redirect(map[req.user.role] || '/auth/login');
  }
  res.render('auth/login', {
    title: 'Login',
    error:   req.query.error   || null,
    success: req.query.success || null
  });
};

// GET /auth/register
exports.getRegister = (req, res) => {
  if (req.user) {
    const map = { admin: '/admin/dashboard', faculty: '/faculty/dashboard', student: '/student/dashboard' };
    return res.redirect(map[req.user.role] || '/');
  }
  res.render('auth/register', { title: 'Register', error: null });
};

// POST /auth/login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.render('auth/login', { title: 'Login', error: 'Email and password are required', success: null });
    }
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user || !(await user.matchPassword(password))) {
      return res.render('auth/login', { title: 'Login', error: 'Invalid email or password', success: null });
    }
    if (!user.isActive) {
      return res.render('auth/login', { title: 'Login', error: 'Your account has been deactivated. Contact admin.', success: null });
    }
    generateToken(user._id, res);
    const redirectMap = { admin: '/admin/dashboard', faculty: '/faculty/dashboard', student: '/student/dashboard' };
    return res.redirect(redirectMap[user.role] || '/auth/login');
  } catch (err) {
    console.error('Login error:', err);
    res.render('auth/login', { title: 'Login', error: 'Server error. Please try again.', success: null });
  }
};

// POST /auth/register
exports.register = async (req, res) => {
  const renderErr = (msg) => res.render('auth/register', { title: 'Register', error: msg });

  try {
    const { role, name, email, password, confirmPassword, department, adminCode } = req.body;

    // ── Basic validation ──
    if (!role || !['student', 'faculty', 'admin'].includes(role))
      return renderErr('Please select a valid role');
    if (!name  || !String(name).trim())  return renderErr('Full name is required');
    if (!email || !String(email).trim()) return renderErr('Email address is required');
    if (!password)                       return renderErr('Password is required');
    if (password.length < 6)             return renderErr('Password must be at least 6 characters');
    if (password !== confirmPassword)    return renderErr('Passwords do not match');

    const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existing) return renderErr('This email is already registered');

    if (role === 'admin') {
      if (!adminCode || String(adminCode).trim() !== ADMIN_REGISTER_CODE)
        return renderErr('Invalid admin access code. Contact the system administrator.');
    }

    // ── Safe string helper ──
    const safeStr = (val) => {
      if (!val) return '';
      if (Array.isArray(val)) return String(val[0] || '').trim();
      return String(val).trim();
    };

    const dept = safeStr(department);

    const userData = {
      name:       safeStr(name),
      email:      String(email).toLowerCase().trim(),
      password,
      role,
      department: dept,
    };

    if (role === 'student') {
      userData.rollNumber = safeStr(req.body.studentRollNumber);
      userData.year       = req.body.year ? parseInt(req.body.year) : null;
    }

    let subjectNames = [];
    if (role === 'faculty') {
      userData.designation = safeStr(req.body.designation);
      userData.rollNumber  = safeStr(req.body.employeeId);
      const subjectsRaw    = req.body.subjects;
      if (subjectsRaw) {
        subjectNames = safeStr(subjectsRaw).split(',').map(s => s.trim()).filter(Boolean);
        userData.subjects = subjectNames;
      }
    }

    if (role === 'admin') {
      userData.designation = safeStr(req.body.adminDesignation) || 'Administrator';
    }

    // ── Create user ──
    const user = await User.create(userData);

    // ── Auto-create Subject documents for faculty subjects ──
    // This ensures subjects appear in the feedback form dropdown
    if (role === 'faculty' && subjectNames.length > 0) {
      for (const subName of subjectNames) {
        try {
          // Check if a subject with same name + faculty already exists
          const exists = await Subject.findOne({
            name:    { $regex: new RegExp('^' + subName + '$', 'i') },
            faculty: user._id
          });
          if (!exists) {
            await Subject.create({
              name:       subName,
              department: dept || 'General',
              faculty:    user._id,
              isActive:   true
            });
          }
        } catch (subErr) {
          // If unique code collision, retry with different code (handled by pre-save hook)
          console.warn('Subject create warning:', subErr.message);
        }
      }
    }

    generateToken(user._id, res);
    const redirectMap = { admin: '/admin/dashboard', faculty: '/faculty/dashboard', student: '/student/dashboard' };
    return res.redirect(redirectMap[user.role]);

  } catch (err) {
    console.error('Register error:', err);
    if (err.name === 'ValidationError') {
      return renderErr(Object.values(err.errors).map(e => e.message).join(', '));
    }
    return renderErr(err.message || 'Registration failed. Please try again.');
  }
};

// GET /auth/logout
exports.logout = (req, res) => {
  res.clearCookie('token');
  return res.redirect('/auth/login');
};

// GET /auth/me (API)
exports.getMe = async (req, res) => {
  res.json({ success: true, user: req.user.toPublicJSON() });
};
