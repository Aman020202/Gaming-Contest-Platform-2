const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Tournament = require('../models/Tournament');
const Registration = require('../models/Registration');
const { adminAuth } = require('../middleware/auth');

// @route   GET /api/admin/users
// @desc    Get all users (Admin only)
// @access  Private/Admin
router.get('/users', adminAuth, async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '' } = req.query;
    const skip = (page - 1) * limit;
    
    let filter = {};
    if (search) {
      filter = {
        $or: [
          { username: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
          { mobile: { $regex: search, $options: 'i' } }
        ]
      };
    }
    
    const users = await User.find(filter, '-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const totalUsers = await User.countDocuments(filter);
    
    res.json({
      success: true,
      users: users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: totalUsers,
        pages: Math.ceil(totalUsers / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   GET /api/admin/users/:id
// @desc    Get user details (Admin only)
// @access  Private/Admin
router.get('/users/:id', adminAuth, async (req, res) => {
  try {
    const user = await User.findById(req.params.id, '-password');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // Get user's registrations
    const registrations = await Registration.find({ user: user._id })
      .populate('tournament', 'title game type prizePool')
      .sort({ registeredAt: -1 });
    
    res.json({
      success: true,
      user: user,
      registrations: registrations,
      totalRegistrations: registrations.length,
      totalSpent: registrations.reduce((sum, reg) => sum + reg.paymentAmount, 0)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   PUT /api/admin/users/:id/wallet
// @desc    Update user wallet balance (Admin only)
// @access  Private/Admin
router.put('/users/:id/wallet', adminAuth, async (req, res) => {
  try {
    const { amount, type, reason } = req.body; // type: 'add' or 'deduct'
    
    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Invalid amount' });
    }
    
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    if (type === 'deduct' && user.walletBalance < amount) {
      return res.status(400).json({ 
        error: 'Insufficient balance',
        currentBalance: user.walletBalance
      });
    }
    
    const oldBalance = user.walletBalance;
    
    if (type === 'add') {
      user.walletBalance += amount;
    } else if (type === 'deduct') {
      user.walletBalance -= amount;
    }
    
    await user.save();
    
    res.json({
      success: true,
      message: `Wallet ${type === 'add' ? 'credited' : 'debited'} with ₹${amount}`,
      user: {
        id: user._id,
        username: user.username,
        oldBalance: oldBalance,
        newBalance: user.walletBalance,
        transaction: {
          type: type,
          amount: amount,
          reason: reason || 'Admin adjustment'
        }
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   PUT /api/admin/tournaments/:id/status
// @desc    Update tournament status (Admin only)
// @access  Private/Admin
router.put('/tournaments/:id/status', adminAuth, async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['upcoming', 'registration-open', 'live', 'completed', 'cancelled'];
    
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    
    const tournament = await Tournament.findById(req.params.id);
    
    if (!tournament) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    
    tournament.status = status;
    
    // If setting to live, generate game room credentials
    if (status === 'live') {
      tournament.gameRoomId = 'ROOM-' + Math.random().toString(36).substr(2, 8).toUpperCase();
      tournament.gameRoomPassword = Math.random().toString(36).substr(2, 6);
      
      // Update all registrations for this tournament
      await Registration.updateMany(
        { tournament: tournament._id },
        { 
          gameRoomId: tournament.gameRoomId,
          gameRoomPassword: tournament.gameRoomPassword,
          status: 'playing'
        }
      );
    }
    
    // If setting to completed, calculate winners
    if (status === 'completed') {
      await calculateWinners(tournament._id);
    }
    
    await tournament.save();
    
    res.json({
      success: true,
      message: `Tournament status updated to ${status}`,
      tournament: {
        id: tournament._id,
        title: tournament.title,
        status: tournament.status,
        gameRoomId: tournament.gameRoomId,
        gameRoomPassword: tournament.gameRoomPassword
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Helper function to calculate winners
async function calculateWinners(tournamentId) {
  const tournament = await Tournament.findById(tournamentId);
  const registrations = await Registration.find({ tournament: tournamentId })
    .sort({ registeredAt: 1 })
    .limit(tournament.prizeDistribution.length);
  
  // Assign positions based on registration order (for demo)
  // In real app, this would be based on game results
  for (let i = 0; i < registrations.length; i++) {
    const registration = registrations[i];
    const prizeInfo = tournament.prizeDistribution[i];
    
    if (prizeInfo) {
      registration.position = i + 1;
      registration.prizeWon = prizeInfo.prize;
      registration.status = 'finished';
      
      // Add prize to user's wallet
      await User.findByIdAndUpdate(registration.user, {
        $inc: { 
          walletBalance: prizeInfo.prize,
          contestsWon: 1
        }
      });
      
      await registration.save();
    }
  }
}

// @route   GET /api/admin/registrations
// @desc    Get all registrations with filters (Admin only)
// @access  Private/Admin
router.get('/registrations', adminAuth, async (req, res) => {
  try {
    const { tournamentId, status, page = 1, limit = 50 } = req.query;
    const skip = (page - 1) * limit;
    
    let filter = {};
    if (tournamentId) filter.tournament = tournamentId;
    if (status) filter.status = status;
    
    const registrations = await Registration.find(filter)
      .populate('user', 'username email')
      .populate('tournament', 'title game type')
      .sort({ registeredAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Registration.countDocuments(filter);
    
    // Calculate total entry fees collected
    const revenueData = await Registration.aggregate([
      { $match: filter },
      { $group: { _id: null, total: { $sum: '$paymentAmount' } } }
    ]);
    
    res.json({
      success: true,
      registrations: registrations,
      stats: {
        total: total,
        totalRevenue: revenueData[0]?.total || 0,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   GET /api/admin/stats
// @desc    Get admin statistics dashboard
// @access  Private/Admin
router.get('/stats', adminAuth, async (req, res) => {
  try {
    // User stats
    const totalUsers = await User.countDocuments();
    const newUsersToday = await User.countDocuments({
      createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) }
    });
    
    // Tournament stats
    const totalTournaments = await Tournament.countDocuments();
    const liveTournaments = await Tournament.countDocuments({ status: 'live' });
    
    // Registration stats
    const totalRegistrations = await Registration.countDocuments();
    const todayRegistrations = await Registration.countDocuments({
      registeredAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) }
    });
    
    // Revenue stats
    const revenueData = await Registration.aggregate([
      { $match: { paymentStatus: 'completed' } },
      { $group: { _id: null, total: { $sum: '$paymentAmount' } } }
    ]);
    
    const prizeData = await Registration.aggregate([
      { $match: { prizeWon: { $gt: 0 } } },
      { $group: { _id: null, total: { $sum: '$prizeWon' } } }
    ]);
    
    // Recent activity
    const recentRegistrations = await Registration.find()
      .populate('user', 'username')
      .populate('tournament', 'title')
      .sort({ registeredAt: -1 })
      .limit(5);
    
    const recentTournaments = await Tournament.find()
      .sort({ createdAt: -1 })
      .limit(5);
    
    res.json({
      success: true,
      stats: {
        users: {
          total: totalUsers,
          newToday: newUsersToday
        },
        tournaments: {
          total: totalTournaments,
          live: liveTournaments
        },
        registrations: {
          total: totalRegistrations,
          today: todayRegistrations
        },
        financial: {
          totalRevenue: revenueData[0]?.total || 0,
          totalPrizes: prizeData[0]?.total || 0,
          netRevenue: (revenueData[0]?.total || 0) - (prizeData[0]?.total || 0)
        }
      },
      recent: {
        registrations: recentRegistrations,
        tournaments: recentTournaments
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   GET /api/admin/test
// @desc    Test admin routes
// @access  Private/Admin
router.get('/test', adminAuth, (req, res) => {
  res.json({ 
    success: true,
    message: 'Admin routes are working!',
    adminId: req.userId,
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
