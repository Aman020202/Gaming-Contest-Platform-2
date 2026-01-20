const mongoose = require('mongoose');

const tournamentSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true },
  game: { type: String, required: true, trim: true },
  type: { type: String, enum: ['individual', 'duo', 'squad'], required: true },
  teamSize: { type: Number, default: 1, min: 1, max: 5 },
  entryFee: { type: Number, required: true, min: 0 },
  prizePool: { type: Number, required: true, min: 0 },
  prizeDistribution: { type: Array, default: [
    { position: 1, prize: 50, percentage: 50 },
    { position: 2, prize: 30, percentage: 30 },
    { position: 3, prize: 20, percentage: 20 }
  ]},
  registrationStart: { type: Date, required: true },
  registrationEnd: { type: Date, required: true },
  tournamentStart: { type: Date, required: true },
  maxParticipants: { type: Number, required: true, min: 2 },
  currentParticipants: { type: Number, default: 0 },
  gameRoomId: { type: String, default: '' },
  gameRoomPassword: { type: String, default: '' },
  status: { type: String, enum: ['upcoming', 'registration-open', 'live', 'completed', 'cancelled'], default: 'upcoming' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const Tournament = mongoose.model('Tournament', tournamentSchema);
module.exports = Tournament;