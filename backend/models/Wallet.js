const mongoose = require('mongoose');

const WalletSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  balance: {
    type: Number,
    default: 0,
    required: true
  },
  transactions: [
    {
      type: {
        type: String,
        enum: ['deposit', 'withdrawal', 'tournament_payment', 'prize_won', 'refund'],
        required: true
      },
      amount: {
        type: Number,
        required: true
      },
      description: {
        type: String
      },
      tournament: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tournament'
      },
      status: {
        type: String,
        enum: ['pending', 'completed', 'failed', 'cancelled'],
        default: 'completed'
      },
      createdAt: {
        type: Date,
        default: Date.now
      }
    }
  ],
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
WalletSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Static method to get or create wallet for user
WalletSchema.statics.getWalletForUser = async function(userId) {
  let wallet = await this.findOne({ user: userId });
  
  if (!wallet) {
    wallet = await this.create({ 
      user: userId, 
      balance: 1000 // Default starting balance
    });
  }
  
  return wallet;
};

// Method to add transaction
WalletSchema.methods.addTransaction = function(transactionData) {
  this.transactions.push(transactionData);
  return this.save();
};

// Method to deposit funds
WalletSchema.methods.deposit = async function(amount, description = 'Deposit') {
  this.balance += amount;
  
  await this.addTransaction({
    type: 'deposit',
    amount: amount,
    description: description,
    status: 'completed'
  });
  
  return this.save();
};

// Method to withdraw funds
WalletSchema.methods.withdraw = async function(amount, description = 'Withdrawal') {
  if (this.balance < amount) {
    throw new Error('Insufficient funds');
  }
  
  this.balance -= amount;
  
  await this.addTransaction({
    type: 'withdrawal',
    amount: amount,
    description: description,
    status: 'completed'
  });
  
  return this.save();
};

// Method to pay tournament entry
WalletSchema.methods.payTournamentEntry = async function(tournamentId, entryFee, tournamentName) {
  if (this.balance < entryFee) {
    throw new Error('Insufficient funds for tournament entry');
  }
  
  this.balance -= entryFee;
  
  await this.addTransaction({
    type: 'tournament_payment',
    amount: entryFee,
    description: `Entry fee for tournament: ${tournamentName}`,
    tournament: tournamentId,
    status: 'completed'
  });
  
  return this.save();
};

// Method to add prize winnings
WalletSchema.methods.addPrize = async function(tournamentId, amount, tournamentName) {
  this.balance += amount;
  
  await this.addTransaction({
    type: 'prize_won',
    amount: amount,
    description: `Prize winnings from tournament: ${tournamentName}`,
    tournament: tournamentId,
    status: 'completed'
  });
  
  return this.save();
};

// Virtual for formatted balance
WalletSchema.virtual('formattedBalance').get(function() {
  return `$${this.balance.toFixed(2)}`;
});

module.exports = mongoose.model('Wallet', WalletSchema);