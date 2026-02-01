const express = require('express');
const router = express.Router();
const { protect, admin } = require('../middleware/auth');
const Registration = require('../models/Registration');
const Tournament = require('../models/Tournament');
const User = require('../models/User');

// @route   GET /api/registrations
// @desc    Get user's registrations
// @access  Private
router.get('/', protect, async (req, res) => {
  try {
    const registrations = await Registration.find({ user: req.user.id })
      .populate('tournament', 'name entryFee prizePool status startDate endDate')
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      count: registrations.length,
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

// @route   GET /api/registrations/:id
// @desc    Get single registration
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const registration = await Registration.findById(req.params.id)
      .populate('tournament', 'name entryFee prizePool status')
      .populate('user', 'name email');
    
    if (!registration) {
      return res.status(404).json({ 
        success: false, 
        message: 'Registration not found' 
      });
    }
    
    // Check if user owns this registration or is admin
    if (registration.user._id.toString() !== req.user.id.toString() && !req.user.isAdmin) {
      return res.status(403).json({ 
        success: false, 
        message: 'Not authorized to view this registration' 
      });
    }
    
    res.json({
      success: true,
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

// @route   POST /api/registrations
// @desc    Create a new registration
// @access  Private
router.post('/', protect, async (req, res) => {
  try {
    const { tournamentId } = req.body;
    
    // Check if tournament exists
    const tournament = await Tournament.findById(tournamentId);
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
    
    // Check if already registered
    const existingRegistration = await Registration.findOne({
      user: req.user.id,
      tournament: tournamentId
    });
    
    if (existingRegistration) {
      return res.status(400).json({ 
        success: false, 
        message: 'Already registered for this tournament' 
      });
    }
    
    // Check if tournament is full
    const registrationCount = await Registration.countDocuments({ 
      tournament: tournamentId 
    });
    
    if (registrationCount >= tournament.maxParticipants) {
      return res.status(400).json({ 
        success: false, 
        message: 'Tournament is full' 
      });
    }
    
    // Create registration
    const registration = new Registration({
      user: req.user.id,
      tournament: tournamentId,
      paymentStatus: 'pending'
    });
    
    await registration.save();
    
    // Populate tournament details for response
    await registration.populate('tournament', 'name entryFee prizePool');
    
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

// @route   PUT /api/registrations/:id/pay
// @desc    Update registration payment status
// @access  Private
router.put('/:id/pay', protect, async (req, res) => {
  try {
    const registration = await Registration.findById(req.params.id);
    
    if (!registration) {
      return res.status(404).json({ 
        success: false, 
        message: 'Registration not found' 
      });
    }
    
    // Check if user owns this registration
    if (registration.user.toString() !== req.user.id.toString()) {
      return res.status(403).json({ 
        success: false, 
        message: 'Not authorized to update this registration' 
      });
    }
    
    // Update payment status
    registration.paymentStatus = 'paid';
    registration.paidAt = Date.now();
    
    await registration.save();
    
    res.json({
      success: true,
      message: 'Payment status updated to paid',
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

// @route   DELETE /api/registrations/:id
// @desc    Cancel registration
// @access  Private
router.delete('/:id', protect, async (req, res) => {
  try {
    const registration = await Registration.findById(req.params.id);
    
    if (!registration) {
      return res.status(404).json({ 
        success: false, 
        message: 'Registration not found' 
      });
    }
    
    // Check if user owns this registration
    if (registration.user.toString() !== req.user.id.toString()) {
      return res.status(403).json({ 
        success: false, 
        message: 'Not authorized to cancel this registration' 
      });
    }
    
    // Check if tournament has already started
    const tournament = await Tournament.findById(registration.tournament);
    if (tournament && tournament.startDate < new Date()) {
      return res.status(400).json({ 
        success: false, 
        message: 'Cannot cancel registration after tournament has started' 
      });
    }
    
    await registration.remove();
    
    res.json({
      success: true,
      message: 'Registration cancelled successfully'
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

// @route   GET /api/registrations/tournament/:tournamentId
// @desc    Get registrations for a specific tournament
// @access  Private (admin or tournament creator)
router.get('/tournament/:tournamentId', protect, async (req, res) => {
  try {
    const tournament = await Tournament.findById(req.params.tournamentId);
    
    if (!tournament) {
      return res.status(404).json({ 
        success: false, 
        message: 'Tournament not found' 
      });
    }
    
    // Check if user is admin or tournament creator
    const user = await User.findById(req.user.id);
    const isAdminOrCreator = user.isAdmin || 
      tournament.createdBy.toString() === req.user.id.toString();
    
    if (!isAdminOrCreator) {
      return res.status(403).json({ 
        success: false, 
        message: 'Not authorized to view these registrations' 
      });
    }
    
    const registrations = await Registration.find({ 
      tournament: req.params.tournamentId 
    })
      .populate('user', 'name email')
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      count: registrations.length,
      registrations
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

module.exports = router;