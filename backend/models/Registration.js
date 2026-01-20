const mongoose = require('mongoose');

const registrationSchema = new mongoose.Schema({
  // User who is registering
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Tournament being registered for
  tournament: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tournament',
    required: true
  },
  
  // Registration Type: Individual or Team
  registrationType: {
    type: String,
    enum: ['individual', 'team'],
    required: true
  },
  
  // For Individual registration
  playerId: {
    type: String,
    required: function() { return this.registrationType === 'individual'; }
  },
  
  // For Team registration
  teamName: {
    type: String,
    required: function() { return this.registrationType === 'team'; }
  },
  
  teamMembers: [{
    playerId: { type: String, required: true },
    playerName: { type: String }
  }],
  
  // Payment Information
  paymentStatus: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'refunded'],
    default: 'pending'
  },
  
  paymentId: {
    type: String,
    default: ''
  },
  
  paymentAmount: {
    type: Number,
    required: true
  },
  
  // Game Room Access (visible only when tournament starts)
  gameRoomId: {
    type: String,
    default: ''
  },
  
  gameRoomPassword: {
    type: String,
    default: ''
  },
  
  // Result
  position: {
    type: Number,
    default: null
  },
  
  prizeWon: {
    type: Number,
    default: 0
  },
  
  // Status
  status: {
    type: String,
    enum: ['registered', 'checked-in', 'playing', 'finished', 'disqualified'],
    default: 'registered'
  },
  
  // Timestamps
  registeredAt: {
    type: Date,
    default: Date.now
  },
  
  checkedInAt: {
    type: Date,
    default: null
  },
  
  // Metadata
  metadata: {
    type: Object,
    default: {}
  }
});

// Ensure user can't register twice for same tournament
registrationSchema.index({ user: 1, tournament: 1 }, { unique: true });

const Registration = mongoose.model('Registration', registrationSchema);
module.exports = Registration;
