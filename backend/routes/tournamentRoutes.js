const express = require('express');
const router = express.Router();
const { protect, admin } = require('../middleware/auth');
const Tournament = require('../models/Tournament');
const Registration = require('../models/Registration');

// @route   GET /api/tournaments
// @desc    Get all tournaments
// @access  Public
router.get('/', async (req, res) => {
  try {
    const { status, gameType } = req.query;
    let query = {};

    // Filter by status if provided
    if (status) {
      query.status = status;
    }

    // Filter by game type if provided
    if (gameType) {
      query.gameType = gameType;
    }

    const tournaments = await Tournament.find(query).sort({ createdAt: -1 });
    
    res.json({
      success: true,
      count: tournaments.length,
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

// @route   GET /api/tournaments/:id
// @desc    Get single tournament
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const tournament = await Tournament.findById(req.params.id);
    
    if (!tournament) {
      return res.status(404).json({ 
        success: false, 
        message: 'Tournament not found' 
      });
    }
    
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

// @route   POST /api/tournaments/:id/register
// @desc    Register for a tournament
// @access  Private
router.post('/:id/register', protect, async (req, res) => {
  try {
    const tournament = await Tournament.findById(req.params.id);
    
    if (!tournament) {
      return res.status(404).json({ 
        success: false, 
        message: 'Tournament not found' 
      });
    }
    
    // Check if tournament is active
    if (tournament.status !== 'active') {
      return res.status(400).json({ 
        success: false, 
        message: 'Tournament is not active for registration' 
      });
    }
    
    // Check if max participants reached
    const registrationCount = await Registration.countDocuments({ 
      tournament: req.params.id 
    });
    
    if (registrationCount >= tournament.maxParticipants) {
      return res.status(400).json({ 
        success: false, 
        message: 'Tournament is full' 
      });
    }
    
    // Check if user already registered
    const existingRegistration = await Registration.findOne({
      user: req.user.id,
      tournament: req.params.id
    });
    
    if (existingRegistration) {
      return res.status(400).json({ 
        success: false, 
        message: 'Already registered for this tournament' 
      });
    }
    
    // Create registration
    const registration = new Registration({
      user: req.user.id,
      tournament: req.params.id,
      paymentStatus: 'pending' // This would be updated after payment processing
    });
    
    await registration.save();
    
    res.status(201).json({
      success: true,
      message: 'Successfully registered for tournament',
      registration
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

// @route   DELETE /api/tournaments/:id/unregister
// @desc    Unregister from a tournament
// @access  Private
router.delete('/:id/unregister', protect, async (req, res) => {
  try {
    const registration = await Registration.findOneAndDelete({
      user: req.user.id,
      tournament: req.params.id
    });
    
    if (!registration) {
      return res.status(404).json({ 
        success: false, 
        message: 'Registration not found' 
      });
    }
    
    res.json({
      success: true,
      message: 'Successfully unregistered from tournament'
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// @route   GET /api/tournaments/:id/participants
// @desc    Get tournament participants
// @access  Public
router.get('/:id/participants', async (req, res) => {
  try {
    const participants = await Registration.find({ tournament: req.params.id })
      .populate('user', 'name email')
      .select('user paymentStatus registeredAt');
    
    res.json({
      success: true,
      count: participants.length,
      participants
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