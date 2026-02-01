const express = require('express');
const router = express.Router();
const { protect, admin } = require('../middleware/auth');
const User = require('../models/User');
const Tournament = require('../models/Tournament');
const Registration = require('../models/Registration');

// @route   GET /api/admin/dashboard
// @desc    Get admin dashboard data
// @access  Private/Admin
router.get('/dashboard', protect, admin, async (req, res) => {
  try {
    // Get counts for dashboard
    const usersCount = await User.countDocuments();
    const tournamentsCount = await Tournament.countDocuments();
    const registrationsCount = await Registration.countDocuments();
    const activeTournaments = await Tournament.countDocuments({ status: 'active' });
    
    // Calculate total wallet balance from all users
    const users = await User.find({}, 'walletBalance');
    const totalWalletBalance = users.reduce((total, user) => total + (user.walletBalance || 0), 0);
    
    // Get recent registrations
    const recentRegistrations = await Registration.find()
      .populate('user', 'name email')
      .populate('tournament', 'name entryFee')
      .sort({ createdAt: -1 })
      .limit(5);
    
    // Get recent users
    const recentUsers = await User.find()
      .select('name email createdAt isAdmin walletBalance')
      .sort({ createdAt: -1 })
      .limit(5);
    
    // Get recent tournaments
    const recentTournaments = await Tournament.find()
      .sort({ createdAt: -1 })
      .limit(5);
    
    res.json({
      success: true,
      data: {
        counts: {
          users: usersCount,
          tournaments: tournamentsCount,
          registrations: registrationsCount,
          activeTournaments: activeTournaments
        },
        financials: {
          totalWalletBalance: totalWalletBalance,
          averageBalance: usersCount > 0 ? (totalWalletBalance / usersCount).toFixed(2) : 0
        },
        recentRegistrations,
        recentUsers,
        recentTournaments
      }
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   GET /api/admin/users
// @desc    Get all users with pagination
// @access  Private/Admin
router.get('/users', protect, admin, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    
    const users = await User.find()
      .select('-password')
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 });
    
    const total = await User.countDocuments();
    
    res.json({
      success: true,
      count: users.length,
      total,
      pages: Math.ceil(total / limit),
      currentPage: page,
      users
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   GET /api/admin/users/:id
// @desc    Get single user by ID
// @access  Private/Admin
router.get('/users/:id', protect, admin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    // Get user's registrations
    const registrations = await Registration.find({ user: req.params.id })
      .populate('tournament', 'name entryFee status')
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      user: {
        ...user.toObject(),
        registrations: registrations,
        registrationCount: registrations.length
      }
    });
  } catch (err) {
    console.error(err.message);
    
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   PUT /api/admin/users/:id/toggle-admin
// @desc    Toggle user admin status
// @access  Private/Admin
router.put('/users/:id/toggle-admin', protect, admin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    // Cannot remove admin from yourself
    if (user._id.toString() === req.user.id) {
      return res.status(400).json({ 
        success: false, 
        message: 'Cannot change your own admin status' 
      });
    }
    
    user.isAdmin = !user.isAdmin;
    await user.save();
    
    res.json({
      success: true,
      message: `User admin status updated to ${user.isAdmin}`,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isAdmin: user.isAdmin
      }
    });
  } catch (err) {
    console.error(err.message);
    
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   PUT /api/admin/users/:id/update-balance
// @desc    Update user wallet balance
// @access  Private/Admin
router.put('/users/:id/update-balance', protect, admin, async (req, res) => {
  try {
    const { amount, operation, reason } = req.body;
    
    if (!amount || amount <= 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Please enter a valid amount greater than 0' 
      });
    }
    
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    const oldBalance = user.walletBalance;
    let newBalance;
    let message;
    
    if (operation === 'add') {
      user.walletBalance += parseFloat(amount);
      newBalance = user.walletBalance;
      message = `Added $${amount} to user's wallet`;
    } else if (operation === 'subtract') {
      if (user.walletBalance < amount) {
        return res.status(400).json({ 
          success: false, 
          message: 'User has insufficient balance' 
        });
      }
      user.walletBalance -= parseFloat(amount);
      newBalance = user.walletBalance;
      message = `Subtracted $${amount} from user's wallet`;
    } else if (operation === 'set') {
      user.walletBalance = parseFloat(amount);
      newBalance = user.walletBalance;
      message = `Set user's wallet balance to $${amount}`;
    } else {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid operation. Use "add", "subtract", or "set"' 
      });
    }
    
    await user.save();
    
    res.json({
      success: true,
      message: reason ? `${message}. Reason: ${reason}` : message,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      },
      balance: {
        old: oldBalance,
        new: newBalance,
        change: operation === 'set' ? newBalance - oldBalance : (operation === 'add' ? amount : -amount)
      }
    });
  } catch (err) {
    console.error(err.message);
    
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   DELETE /api/admin/users/:id
// @desc    Delete user
// @access  Private/Admin
router.delete('/users/:id', protect, admin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    // Cannot delete yourself
    if (user._id.toString() === req.user.id) {
      return res.status(400).json({ 
        success: false, 
        message: 'Cannot delete your own account' 
      });
    }
    
    // Delete user's registrations
    await Registration.deleteMany({ user: req.params.id });
    
    // Delete user
    await user.remove();
    
    res.json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (err) {
    console.error(err.message);
    
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   POST /api/admin/tournaments
// @desc    Create a new tournament (admin only)
// @access  Private/Admin
router.post('/tournaments', protect, admin, async (req, res) => {
  try {
    const { name, description, gameType, entryFee, prizePool, maxParticipants, startDate, endDate, rules } = req.body;
    
    // Validate required fields
    if (!name || !gameType || !entryFee || !prizePool || !maxParticipants) {
      return res.status(400).json({ 
        success: false, 
        message: 'Please provide all required fields' 
      });
    }
    
    const tournament = new Tournament({
      name,
      description,
      gameType,
      entryFee: parseFloat(entryFee),
      prizePool: parseFloat(prizePool),
      maxParticipants: parseInt(maxParticipants),
      startDate: startDate || new Date(Date.now() + 24 * 60 * 60 * 1000), // Default: tomorrow
      endDate: endDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Default: 7 days from now
      rules: rules || [],
      createdBy: req.user.id,
      status: 'upcoming'
    });
    
    await tournament.save();
    
    res.status(201).json({
      success: true,
      tournament
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   PUT /api/admin/tournaments/:id
// @desc    Update tournament
// @access  Private/Admin
router.put('/tournaments/:id', protect, admin, async (req, res) => {
  try {
    let tournament = await Tournament.findById(req.params.id);
    
    if (!tournament) {
      return res.status(404).json({ 
        success: false, 
        message: 'Tournament not found' 
      });
    }
    
    // Update fields
    const updates = req.body;
    Object.keys(updates).forEach(key => {
      if (key !== '_id' && key !== 'createdBy' && key !== 'createdAt') {
        tournament[key] = updates[key];
      }
    });
    
    tournament.updatedAt = Date.now();
    await tournament.save();
    
    res.json({
      success: true,
      tournament
    });
  } catch (err) {
    console.error(err.message);
    
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ 
        success: false, 
        message: 'Tournament not found' 
      });
    }
    
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   PUT /api/admin/tournaments/:id/status
// @desc    Update tournament status
// @access  Private/Admin
router.put('/tournaments/:id/status', protect, admin, async (req, res) => {
  try {
    const { status } = req.body;
    
    if (!['upcoming', 'active', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid status. Use: upcoming, active, completed, or cancelled' 
      });
    }
    
    let tournament = await Tournament.findById(req.params.id);
    
    if (!tournament) {
      return res.status(404).json({ 
        success: false, 
        message: 'Tournament not found' 
      });
    }
    
    tournament.status = status;
    tournament.updatedAt = Date.now();
    
    // If marking as completed, set end date to now
    if (status === 'completed' && !tournament.endDate) {
      tournament.endDate = Date.now();
    }
    
    await tournament.save();
    
    res.json({
      success: true,
      message: `Tournament status updated to ${status}`,
      tournament
    });
  } catch (err) {
    console.error(err.message);
    
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ 
        success: false, 
        message: 'Tournament not found' 
      });
    }
    
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   DELETE /api/admin/tournaments/:id
// @desc    Delete tournament
// @access  Private/Admin
router.delete('/tournaments/:id', protect, admin, async (req, res) => {
  try {
    const tournament = await Tournament.findById(req.params.id);
    
    if (!tournament) {
      return res.status(404).json({ 
        success: false, 
        message: 'Tournament not found' 
      });
    }
    
    // Also delete all registrations for this tournament
    await Registration.deleteMany({ tournament: req.params.id });
    
    await tournament.remove();
    
    res.json({
      success: true,
      message: 'Tournament deleted successfully'
    });
  } catch (err) {
    console.error(err.message);
    
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ 
        success: false, 
        message: 'Tournament not found' 
      });
    }
    
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   GET /api/admin/tournaments
// @desc    Get all tournaments with filtering
// @access  Private/Admin
router.get('/tournaments', protect, admin, async (req, res) => {
  try {
    const { status, gameType, page, limit } = req.query;
    const pageNum = parseInt(page) || 1;
    const limitNum = parseInt(limit) || 10;
    const skip = (pageNum - 1) * limitNum;
    
    let query = {};
    
    // Filter by status if provided
    if (status) {
      query.status = status;
    }
    
    // Filter by game type if provided
    if (gameType) {
      query.gameType = gameType;
    }
    
    const tournaments = await Tournament.find(query)
      .populate('createdBy', 'name email')
      .skip(skip)
      .limit(limitNum)
      .sort({ createdAt: -1 });
    
    const total = await Tournament.countDocuments(query);
    
    res.json({
      success: true,
      count: tournaments.length,
      total,
      pages: Math.ceil(total / limitNum),
      currentPage: pageNum,
      tournaments
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   GET /api/admin/registrations
// @desc    Get all registrations with filtering
// @access  Private/Admin
router.get('/registrations', protect, admin, async (req, res) => {
  try {
    const { tournamentId, userId, paymentStatus, page, limit } = req.query;
    const pageNum = parseInt(page) || 1;
    const limitNum = parseInt(limit) || 10;
    const skip = (pageNum - 1) * limitNum;
    
    let query = {};
    
    // Filter by tournament if provided
    if (tournamentId) {
      query.tournament = tournamentId;
    }
    
    // Filter by user if provided
    if (userId) {
      query.user = userId;
    }
    
    // Filter by payment status if provided
    if (paymentStatus) {
      query.paymentStatus = paymentStatus;
    }
    
    const registrations = await Registration.find(query)
      .populate('user', 'name email')
      .populate('tournament', 'name entryFee prizePool status')
      .skip(skip)
      .limit(limitNum)
      .sort({ createdAt: -1 });
    
    const total = await Registration.countDocuments(query);
    
    res.json({
      success: true,
      count: registrations.length,
      total,
      pages: Math.ceil(total / limitNum),
      currentPage: pageNum,
      registrations
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   PUT /api/admin/registrations/:id/payment-status
// @desc    Update registration payment status
// @access  Private/Admin
router.put('/registrations/:id/payment-status', protect, admin, async (req, res) => {
  try {
    const { paymentStatus } = req.body;
    
    if (!['pending', 'paid', 'failed', 'refunded'].includes(paymentStatus)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid payment status. Use: pending, paid, failed, or refunded' 
      });
    }
    
    const registration = await Registration.findById(req.params.id);
    
    if (!registration) {
      return res.status(404).json({ 
        success: false, 
        message: 'Registration not found' 
      });
    }
    
    registration.paymentStatus = paymentStatus;
    
    // If marking as paid, set paidAt timestamp
    if (paymentStatus === 'paid' && !registration.paidAt) {
      registration.paidAt = Date.now();
    }
    
    // If refunding, update user's wallet balance
    if (paymentStatus === 'refunded' && registration.paymentStatus === 'paid') {
      const tournament = await Tournament.findById(registration.tournament);
      const user = await User.findById(registration.user);
      
      if (tournament && user) {
        user.walletBalance += tournament.entryFee;
        await user.save();
      }
    }
    
    await registration.save();
    
    res.json({
      success: true,
      message: `Payment status updated to ${paymentStatus}`,
      registration
    });
  } catch (err) {
    console.error(err.message);
    
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ 
        success: false, 
        message: 'Registration not found' 
      });
    }
    
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

module.exports = router;