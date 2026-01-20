const express = require('express');
const router = express.Router();
const Tournament = require('../models/Tournament');
const { auth, adminAuth } = require('../middleware/auth');

// @route   GET /api/tournaments/test
// @desc    Test tournament routes
// @access  Public
router.get('/test', (req, res) => {
  res.json({ message: 'Tournament routes are working!' });
});

// @route   GET /api/tournaments
// @desc    Get all tournaments (with filters)
// @access  Public
router.get('/', async (req, res) => {
  try {
    const { type, status, game } = req.query;
    
    let filter = {};
    if (type) filter.type = type;
    if (status) filter.status = status;
    if (game) filter.game = new RegExp(game, 'i');
    
    const tournaments = await Tournament.find(filter)
      .populate('createdBy', 'username email')
      .sort({ tournamentStart: 1 });
    
    res.json({
      success: true,
      count: tournaments.length,
      tournaments: tournaments
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   GET /api/tournaments/:id
// @desc    Get single tournament
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const tournament = await Tournament.findById(req.params.id)
      .populate('createdBy', 'username email');
    
    if (!tournament) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    
    res.json({
      success: true,
      tournament: tournament
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   POST /api/tournaments
// @desc    Create new tournament (Admin only)
// @access  Private/Admin
router.post('/', adminAuth, async (req, res) => {
  try {
    const {
      title, description, game, type, teamSize,
      entryFee, prizePool, maxParticipants,
      registrationStart, registrationEnd, tournamentStart
    } = req.body;
    
    // Calculate prize distribution if not provided
    const prizeDistribution = req.body.prizeDistribution || [
      { position: 1, prize: prizePool * 0.5, percentage: 50 },
      { position: 2, prize: prizePool * 0.3, percentage: 30 },
      { position: 3, prize: prizePool * 0.2, percentage: 20 }
    ];
    
    const tournament = new Tournament({
      title,
      description,
      game,
      type,
      teamSize: teamSize || (type === 'individual' ? 1 : type === 'duo' ? 2 : 4),
      entryFee,
      prizePool,
      prizeDistribution,
      maxParticipants,
      registrationStart: new Date(registrationStart),
      registrationEnd: new Date(registrationEnd),
      tournamentStart: new Date(tournamentStart),
      createdBy: req.userId,
      status: 'upcoming'
    });
    
    await tournament.save();
    
    res.status(201).json({
      success: true,
      message: 'Tournament created successfully!',
      tournament: tournament
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// @route   GET /api/tournaments/types/count
// @desc    Get count of tournaments by type
// @access  Public
router.get('/types/count', async (req, res) => {
  try {
    const counts = await Tournament.aggregate([
      { $group: { _id: '$type', count: { $sum: 1 } } }
    ]);
    
    res.json({
      success: true,
      counts: counts
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;