const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { auth } = require('../middleware/auth');

// @route   GET /api/wallet/balance
// @desc    Get user wallet balance
// @access  Private
router.get('/balance', auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('walletBalance username');
    
    res.json({
      success: true,
      balance: user.walletBalance,
      username: user.username,
      currency: '₹'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   POST /api/wallet/add-money
// @desc    Add money to wallet (simulated payment)
// @access  Private
router.post('/add-money', auth, async (req, res) => {
  try {
    const { amount } = req.body;
    
    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Invalid amount' });
    }
    
    const user = await User.findById(req.userId);
    user.walletBalance += amount;
    await user.save();
    
    res.json({
      success: true,
      message: `₹${amount} added to wallet`,
      newBalance: user.walletBalance,
      transactionId: 'txn_' + Date.now()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   POST /api/wallet/pay-entry
// @desc    Pay tournament entry fee from wallet
// @access  Private
router.post('/pay-entry', auth, async (req, res) => {
  try {
    const { tournamentId, amount } = req.body;
    
    if (!tournamentId || !amount || amount <= 0) {
      return res.status(400).json({ error: 'Invalid payment details' });
    }
    
    const user = await User.findById(req.userId);
    
    // Check if user has sufficient balance
    if (user.walletBalance < amount) {
      return res.status(400).json({ 
        error: 'Insufficient wallet balance',
        currentBalance: user.walletBalance,
        required: amount
      });
    }
    
    // Deduct amount
    user.walletBalance -= amount;
    await user.save();
    
    res.json({
      success: true,
      message: `Payment of ₹${amount} successful`,
      newBalance: user.walletBalance,
      transactionId: 'entry_' + Date.now(),
      tournamentId: tournamentId
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   GET /api/wallet/transactions
// @desc    Get wallet transactions (mock)
// @access  Private
router.get('/transactions', auth, async (req, res) => {
  try {
    // Mock transactions for now
    const transactions = [
      {
        id: 'txn_1',
        type: 'credit',
        amount: 1000,
        description: 'Wallet Top-up',
        date: new Date(Date.now() - 86400000).toISOString(),
        status: 'completed'
      },
      {
        id: 'txn_2',
        type: 'debit',
        amount: 100,
        description: 'Tournament Entry - Fortnite Solo',
        date: new Date().toISOString(),
        status: 'completed'
      }
    ];
    
    res.json({
      success: true,
      transactions: transactions,
      count: transactions.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   GET /api/wallet/test
// @desc    Test wallet routes
// @access  Public
router.get('/test', (req, res) => {
  res.json({ message: 'Wallet routes are working!' });
});

module.exports = router;
