const express = require('express');
const router = express.Router();
const { protect, admin } = require('../middleware/auth');
const User = require('../models/User');

// @route   GET /api/wallet/balance
// @desc    Get current user's wallet balance
// @access  Private
router.get('/balance', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('walletBalance name email');
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    res.json({
      success: true,
      balance: user.walletBalance,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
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

// @route   POST /api/wallet/deposit
// @desc    Add funds to wallet
// @access  Private
router.post('/deposit', protect, async (req, res) => {
  try {
    const { amount } = req.body;
    
    // Validate amount
    if (!amount || amount <= 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Please enter a valid amount greater than 0' 
      });
    }
    
    // Find user and update balance
    const user = await User.findById(req.user.id);
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    user.walletBalance += parseFloat(amount);
    await user.save();
    
    res.json({
      success: true,
      message: `Successfully deposited $${amount} to your wallet`,
      newBalance: user.walletBalance,
      transaction: {
        type: 'deposit',
        amount: amount,
        timestamp: new Date()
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

// @route   POST /api/wallet/withdraw
// @desc    Withdraw funds from wallet
// @access  Private
router.post('/withdraw', protect, async (req, res) => {
  try {
    const { amount } = req.body;
    
    // Validate amount
    if (!amount || amount <= 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Please enter a valid amount greater than 0' 
      });
    }
    
    // Find user
    const user = await User.findById(req.user.id);
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    // Check if user has sufficient balance
    if (user.walletBalance < amount) {
      return res.status(400).json({ 
        success: false, 
        message: 'Insufficient balance' 
      });
    }
    
    // Update balance
    user.walletBalance -= parseFloat(amount);
    await user.save();
    
    res.json({
      success: true,
      message: `Successfully withdrawn $${amount} from your wallet`,
      newBalance: user.walletBalance,
      transaction: {
        type: 'withdrawal',
        amount: amount,
        timestamp: new Date()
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

// @route   POST /api/wallet/pay-tournament
// @desc    Pay tournament entry fee from wallet
// @access  Private
router.post('/pay-tournament', protect, async (req, res) => {
  try {
    const { tournamentId, entryFee } = req.body;
    
    if (!tournamentId || !entryFee) {
      return res.status(400).json({ 
        success: false, 
        message: 'Tournament ID and entry fee are required' 
      });
    }
    
    // Find user
    const user = await User.findById(req.user.id);
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    // Check if user has sufficient balance
    if (user.walletBalance < entryFee) {
      return res.status(400).json({ 
        success: false, 
        message: 'Insufficient balance to pay tournament entry fee' 
      });
    }
    
    // Deduct entry fee
    user.walletBalance -= parseFloat(entryFee);
    await user.save();
    
    res.json({
      success: true,
      message: `Successfully paid $${entryFee} tournament entry fee`,
      newBalance: user.walletBalance,
      paymentDetails: {
        tournamentId: tournamentId,
        amount: entryFee,
        timestamp: new Date()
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

// @route   GET /api/wallet/transactions
// @desc    Get wallet transaction history
// @access  Private
router.get('/transactions', protect, async (req, res) => {
  try {
    // Note: You might want to create a Transaction model for better tracking
    // For now, we'll return a placeholder
    res.json({
      success: true,
      message: 'Transaction history endpoint',
      transactions: [] // This would be populated with actual transactions
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   GET /api/wallet/admin/all-balances
// @desc    Get all users' wallet balances (admin only)
// @access  Private/Admin
router.get('/admin/all-balances', protect, admin, async (req, res) => {
  try {
    const users = await User.find()
      .select('name email walletBalance createdAt')
      .sort({ walletBalance: -1 });
    
    const totalBalance = users.reduce((sum, user) => sum + user.walletBalance, 0);
    
    res.json({
      success: true,
      count: users.length,
      totalBalance: totalBalance,
      users: users.map(user => ({
        id: user._id,
        name: user.name,
        email: user.email,
        balance: user.walletBalance,
        joined: user.createdAt
      }))
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   PUT /api/wallet/admin/adjust-balance/:userId
// @desc    Adjust user's wallet balance (admin only)
// @access  Private/Admin
router.put('/admin/adjust-balance/:userId', protect, admin, async (req, res) => {
  try {
    const { amount, reason } = req.body;
    const { userId } = req.params;
    
    if (!amount) {
      return res.status(400).json({ 
        success: false, 
        message: 'Amount is required' 
      });
    }
    
    // Find user
    const user = await User.findById(userId);
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    // Update balance
    const oldBalance = user.walletBalance;
    user.walletBalance += parseFloat(amount);
    await user.save();
    
    res.json({
      success: true,
      message: `Adjusted balance by $${amount}. Reason: ${reason || 'No reason provided'}`,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      },
      balance: {
        old: oldBalance,
        new: user.walletBalance,
        change: amount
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

module.exports = router;