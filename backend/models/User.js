const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please add a name'],
    trim: true,
    maxlength: [50, 'Name cannot be more than 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Please add an email'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Please add a valid email'
    ]
  },
  password: {
    type: String,
    required: [true, 'Please add a password'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false
  },
  isAdmin: {
    type: Boolean,
    default: false,
    required: true
  },
  walletBalance: {
    type: Number,
    default: 1000, // Starting balance for new users
    min: [0, 'Balance cannot be negative']
  },
  profileImage: {
    type: String,
    default: 'default-avatar.png'
  },
  phone: {
    type: String,
    match: [/^\d{10}$/, 'Please add a valid 10-digit phone number']
  },
  country: {
    type: String,
    default: 'India'
  },
  gamingId: {
    type: String,
    unique: true,
    sparse: true // Allows null/undefined values while maintaining uniqueness for non-null values
  },
  bio: {
    type: String,
    maxlength: [500, 'Bio cannot be more than 500 characters']
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date
  },
  loginCount: {
    type: Number,
    default: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Update the updatedAt timestamp before saving
UserSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Encrypt password using bcrypt before saving
UserSchema.pre('save', async function(next) {
  // Only run this function if password was modified
  if (!this.isModified('password')) {
    return next();
  }
  
  try {
    // Generate salt
    const salt = await bcrypt.genSalt(10);
    // Hash password
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Compare entered password with hashed password in database
UserSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Method to update last login
UserSchema.methods.updateLastLogin = function() {
  this.lastLogin = new Date();
  this.loginCount += 1;
  return this.save();
};

// Method to check if user can afford a purchase
UserSchema.methods.canAfford = function(amount) {
  return this.walletBalance >= amount;
};

// Method to deduct from wallet
UserSchema.methods.deductFromWallet = async function(amount, description) {
  if (!this.canAfford(amount)) {
    throw new Error('Insufficient funds');
  }
  
  this.walletBalance -= amount;
  await this.save();
  
  return {
    success: true,
    newBalance: this.walletBalance,
    transaction: {
      type: 'deduction',
      amount: amount,
      description: description || 'Payment',
      timestamp: new Date()
    }
  };
};

// Method to add to wallet
UserSchema.methods.addToWallet = async function(amount, description) {
  this.walletBalance += amount;
  await this.save();
  
  return {
    success: true,
    newBalance: this.walletBalance,
    transaction: {
      type: 'addition',
      amount: amount,
      description: description || 'Deposit',
      timestamp: new Date()
    }
  };
};

// Virtual for formatted wallet balance
UserSchema.virtual('formattedBalance').get(function() {
  return `$${this.walletBalance.toFixed(2)}`;
});

// Virtual for account age
UserSchema.virtual('accountAge').get(function() {
  const now = new Date();
  const created = new Date(this.createdAt);
  const diffTime = Math.abs(now - created);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
});

// Ensure virtuals are included when converting to JSON
UserSchema.set('toJSON', { virtuals: true });
UserSchema.set('toObject', { virtuals: true });

// Create compound index for common queries
UserSchema.index({ email: 1, isActive: 1 });
UserSchema.index({ createdAt: -1 });
UserSchema.index({ walletBalance: -1 });

module.exports = mongoose.model('User', UserSchema);