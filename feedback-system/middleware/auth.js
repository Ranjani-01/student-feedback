const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Protect routes - verify JWT token
 * Always clears bad cookies before redirecting to prevent ERR_TOO_MANY_REDIRECTS
 */
const protect = async (req, res, next) => {
  let token;

  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    if (req.xhr || req.headers.accept?.includes('application/json')) {
      return res.status(401).json({ success: false, message: 'Not authenticated. Please login.' });
    }
    return res.redirect('/auth/login');
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');

    if (!user || !user.isActive) {
      res.clearCookie('token');
      if (req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(401).json({ success: false, message: 'User not found or deactivated' });
      }
      return res.redirect('/auth/login');
    }

    req.user = user;
    res.locals.user = user;
    next();
  } catch (err) {
    res.clearCookie('token');
    if (req.xhr || req.headers.accept?.includes('application/json')) {
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }
    return res.redirect('/auth/login');
  }
};

/**
 * Role authorization middleware factory
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) return res.redirect('/auth/login');
    if (!roles.includes(req.user.role)) {
      if (req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(403).json({ success: false, message: 'Access denied: insufficient permissions' });
      }
      return res.status(403).render('error', {
        title: '403 Forbidden',
        message: 'You do not have permission to access this page.',
        user: req.user
      });
    }
    next();
  };
};

/**
 * Optional auth - attaches user if valid token found, never blocks request.
 * Clears bad/expired cookies to prevent ERR_TOO_MANY_REDIRECTS loops.
 */
const optionalAuth = async (req, res, next) => {
  const token = req.cookies?.token;
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (user && user.isActive) {
        req.user = user;
        res.locals.user = user;
      } else {
        res.clearCookie('token');
      }
    } catch {
      res.clearCookie('token');
    }
  }
  next();
};

/**
 * Generate JWT and set secure HttpOnly cookie
 */
const generateToken = (userId, res) => {
  const token = jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });
  res.cookie('token', token, {
    expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax'
  });
  return token;
};

module.exports = { protect, authorize, optionalAuth, generateToken };
