// GameBattle Platform - Backend Server
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

// Create Express app
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Import Routes
const userRoutes = require('./routes/userRoutes');
const tournamentRoutes = require('./routes/tournamentRoutes');
const registrationRoutes = require('./routes/registrationRoutes');
const walletRoutes = require('./routes/walletRoutes');
const adminRoutes = require('./routes/adminRoutes');

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI)
.then(() => {
  console.log('✅ MongoDB Connected Successfully!');
  console.log(`📊 Database: ${mongoose.connection.name}`);
})
.catch(err => {
  console.error('❌ MongoDB Connection Error:', err.message);
});

// Use Routes
app.use('/api/users', userRoutes);
app.use('/api/tournaments', tournamentRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/admin', adminRoutes);

// Test Routes
app.get('/api/test', (req, res) => {
  res.json({
    message: 'Backend API is working!',
    database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
    data: {
      user: 'Test User',
      game: 'Test Tournament'
    }
  });
});

app.get('/api/test-user', async (req, res) => {
  try {
    const User = require('./models/User');
    res.json({
      message: '✅ User model loaded successfully!',
      modelFields: Object.keys(User.schema.paths).slice(0, 10)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/test-tournament', async (req, res) => {
  try {
    const Tournament = require('./models/Tournament');
    res.json({
      message: '✅ Tournament model loaded successfully!',
      modelFields: Object.keys(Tournament.schema.paths)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/test-registration', async (req, res) => {
  try {
    const Registration = require('./models/Registration');
    res.json({
      message: '✅ Registration model loaded successfully!',
      modelFields: Object.keys(Registration.schema.paths).slice(0, 15)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Health Check Route
app.get('/', (req, res) => {
  const dbStatus = mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected';
  
  res.json({
    message: '🎮 GameBattle Backend Server is Running!',
    status: 'Active',
    version: '1.0.0',
    database: dbStatus,
    timestamp: new Date().toISOString()
  });
});

// Start Server
const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 Health check: http://localhost:${PORT}`);
  console.log(`🔧 Test API: http://localhost:${PORT}/api/test`);
  console.log(`⚠️  Note: Using port ${PORT} because 5000 is used by AirPlay on Mac`);
});