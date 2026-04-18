require('dotenv').config();
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');
const { optionalAuth } = require('./middleware/auth');

const app = express();

// Connect DB
connectDB();

// Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'", "'unsafe-inline'", "cdnjs.cloudflare.com"],
      styleSrc:   ["'self'", "'unsafe-inline'", "fonts.googleapis.com", "cdnjs.cloudflare.com"],
      fontSrc:    ["'self'", "fonts.gstatic.com", "cdnjs.cloudflare.com"],
      imgSrc:     ["'self'", "data:", "blob:"],
      mediaSrc:   ["'self'", "blob:"],
      connectSrc: ["'self'"]
    }
  }
}));

app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true }));
app.use(compression());

// Rate limiting on auth routes only
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX) || 100,
  message: { success: false, message: 'Too many requests, please try again later.' }
});
app.use('/auth', limiter);

if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

// Body parsers
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Attach user to all views (clears bad cookies internally)
app.use(optionalAuth);

// ── Routes ──
app.use('/auth',    require('./routes/auth'));
app.use('/admin',   require('./routes/admin'));
app.use('/student', require('./routes/student'));
app.use('/faculty', require('./routes/faculty'));

// Root: redirect based on role, or to login
app.get('/', (req, res) => {
  if (!req.user) return res.redirect('/auth/login');
  const map = { admin: '/admin/dashboard', faculty: '/faculty/dashboard', student: '/student/dashboard' };
  return res.redirect(map[req.user.role] || '/auth/login');
});

// /dashboard: same logic — direct role redirect, no loops
app.get('/dashboard', (req, res) => {
  if (!req.user) return res.redirect('/auth/login');
  const map = { admin: '/admin/dashboard', faculty: '/faculty/dashboard', student: '/student/dashboard' };
  const dest = map[req.user.role];
  if (!dest) return res.redirect('/auth/login');
  return res.redirect(dest);
});

// 404 handler
app.use((req, res) => {
  res.status(404).render('error', {
    title: '404 Not Found',
    message: 'The page you are looking for does not exist.',
    user: res.locals.user || null
  });
});

// Central error handler
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🚀 SFMS running → http://localhost:${PORT}`);
  console.log(`📊 Env: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔑 Admin: ${process.env.ADMIN_EMAIL} / ${process.env.ADMIN_PASSWORD}\n`);
});

module.exports = app;
