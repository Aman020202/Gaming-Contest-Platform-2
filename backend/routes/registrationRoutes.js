const express = require('express');
const router = express.Router();
const Registration = require('../models/Registration');
const Tournament = require('../models/Tournament');
const User = require('../models/User');
const { auth } = require('../middleware/auth');

// @route   POST /api/registrations
// @desc    Register for a tournament
// @access  Private
router.post('/', auth, async (req, res) => {
  try {
    const { tournamentId, playerId, teamName, teamMembers } = req.body;
    const userId = req.userId;

    // Check if tournament exists
    const tournament = await Tournament.findById(tournamentId);
    if (!tournament) {
      return res.status(404).json({ error: 'Tournament not found' });
    }

    // Check if registration is open
    const now = new Date();
    if (now < tournament.registrationStart || now > tournament.registrationEnd) {
      return res.status(400).json({ error: 'Registration is not open for this tournament' });
    }

    // Check if tournament is full
    if (tournament.currentParticipants >= tournament.maxParticipants) {
      return res.status(400).json({ error: 'Tournament is full' });
    }

    // Check if user already registered
    const existingRegistration = await Registration.findOne({
      user: userId,
      tournament: tournamentId
    });
    
    if (existingRegistration) {
      return res.status(400).json({ error: 'Already registered for this tournament' });
    }

    // Determine registration type based on tournament type
    let registrationType = 'individual';
    let registrationData = {
      user: userId,
      tournament: tournamentId,
      paymentAmount: tournament.entryFee,
      status: 'registered'
    };

    if (tournament.type === 'individual') {
      if (!playerId) {
        return res.status(400).json({ error: 'Player ID is required for individual tournament' });
      }
      registrationData.registrationType = 'individual';
      registrationData.playerId = playerId;
    } 
    else if (tournament.type === 'duo' || tournament.type === 'squad') {
      registrationType = 'team';
      
      if (!teamName) {
        return res.status(400).json({ error: 'Team name is required for team tournament' });
      }
      
      if (!teamMembers || teamMembers.length !== tournament.teamSize - 1) {
        return res.status(400).json({ 
          error: `Please provide ${tournament.teamSize - 1} team member(s) for ${tournament.type} tournament` 
        });
      }

      registrationData.registrationType = 'team';
      registrationData.teamName = teamName;
      registrationData.teamMembers = teamMembers;
    }

    // Create registration
    const registration = new Registration(registrationData);

    // Check user wallet balance
    const user = await User.findById(userId);
    
    if (user.walletBalance < tournament.entryFee) {
      return res.status(400).json({ 
        error: 'Insufficient wallet balance',
        currentBalance: user.walletBalance,
        required: tournament.entryFee
      });
    }
    
    // Deduct from wallet
    user.walletBalance -= tournament.entryFee;
    await user.save();
    
    // Update payment status
    registration.paymentStatus = 'completed';
    registration.paymentId = 'wallet_' + Date.now();
    registration.paymentAmount = tournament.entryFee;
    await registration.save();

    // Update tournament participant count
    tournament.currentParticipants += 1;
    await tournament.save();

    // Update user's total contests
    await User.findByIdAndUpdate(userId, { $inc: { totalContests: 1 } });

    res.status(201).json({
      success: true,
      message: 'Successfully registered for tournament!',
      registration: registration,
      tournament: {
        id: tournament._id,
        title: tournament.title,
        currentParticipants: tournament.currentParticipants,
        maxParticipants: tournament.maxParticipants
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   GET /api/registrations/my
// @desc    Get user's registrations
// @access  Private
router.get('/my', auth, async (req, res) => {
  try {
    const registrations = await Registration.find({ user: req.userId })
      .populate('tournament', 'title game type status tournamentStart prizePool')
      .sort({ registeredAt: -1 });

    res.json({
      success: true,
      count: registrations.length,
      registrations: registrations
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   GET /api/registrations/tournament/:tournamentId
// @desc    Get all registrations for a tournament
// @access  Public
router.get('/tournament/:tournamentId', async (req, res) => {
  try {
    const registrations = await Registration.find({ 
      tournament: req.params.tournamentId 
    })
    .populate('user', 'username email')
    .sort({ registeredAt: 1 });

    res.json({
      success: true,
      count: registrations.length,
      registrations: registrations
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   GET /api/registrations/test
// @desc    Test registration routes
// @access  Public
router.get('/test', (req, res) => {
  res.json({ message: 'Registration routes are working!' });
});

module.exports = router;
