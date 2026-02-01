const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Protect routes - verify JWT token
exports.protect = async (req, res, next) => {
  let token;

  // Check for token in headers
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ 
      success: false, 
      message: 'Not authorized to access this route' 
    });
  }

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Add user id to request
    req.user = decoded.user;
    
    next();
  } catch (err) {
    return res.status(401).json({ 
      success: false, 
      message: 'Not authorized to access this route' 
    });
  }
};

// Admin only middleware
exports.admin = async (req, res, next) => {
  try {
    // Get user from database using ID from token
    const user = await User.findById(req.user.id);
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    // Check if user is admin
    if (!user.isAdmin) {
      return res.status(403).json({ 
        success: false, 
        message: 'Not authorized as admin' 
      });
    }
    
    next();
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};