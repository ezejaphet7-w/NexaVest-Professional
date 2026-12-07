
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const db = new sqlite3.Database(
  path.join(__dirname, 'nexavest.db'),
  (err) => {
    if (err) {
      console.error('Database connection failed:', err.message);
    } else {
      console.log('NexaVest database connected.');
    }
  }
);

db.serialize(() => {

  // USER ACCOUNTS
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    username TEXT UNIQUE COLLATE NOCASE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer',
    status TEXT NOT NULL DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // INVESTMENT PLANS
  db.run(`CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    minimum_amount REAL NOT NULL DEFAULT 0,
    risk_level TEXT NOT NULL DEFAULT 'Not rated',
    term TEXT NOT NULL DEFAULT 'Not specified',
    status TEXT NOT NULL DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // ADMIN AUDIT LOGS
  db.run(`CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER,
    action TEXT NOT NULL,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // CRYPTOCURRENCY PAYMENT METHODS
  db.run(`CREATE TABLE IF NOT EXISTS payment_methods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    asset TEXT NOT NULL,
    network TEXT NOT NULL,
    wallet_address TEXT NOT NULL,
    instructions TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // CUSTOMER DEPOSITS
  db.run(`CREATE TABLE IF NOT EXISTS deposits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    payment_method_id INTEGER,
    asset TEXT NOT NULL,
    network TEXT NOT NULL,
    amount REAL NOT NULL,
    transaction_hash TEXT,
    proof_url TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT DEFAULT '',
    reviewed_by INTEGER,
    reviewed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // CUSTOMER WITHDRAWALS
  db.run(`CREATE TABLE IF NOT EXISTS withdrawals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    asset TEXT NOT NULL,
    network TEXT NOT NULL,
    amount REAL NOT NULL,
    destination_address TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT DEFAULT '',
    processed_by INTEGER,
    processed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // WALLET TRANSACTION HISTORY
  db.run(`CREATE TABLE IF NOT EXISTS wallet_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    asset TEXT NOT NULL,
    amount REAL NOT NULL,
    reference TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // DATABASE INDEXES
  db.run(`CREATE INDEX IF NOT EXISTS idx_deposits_user
    ON deposits(user_id)`);

  db.run(`CREATE INDEX IF NOT EXISTS idx_deposits_status
    ON deposits(status)`);

  db.run(`CREATE INDEX IF NOT EXISTS idx_withdrawals_user
    ON withdrawals(user_id)`);

  db.run(`CREATE INDEX IF NOT EXISTS idx_withdrawals_status
    ON withdrawals(status)`);

  // DEFAULT INVESTMENT PLANS
  db.get('SELECT COUNT(*) AS total FROM plans', (err, row) => {
    if (err) {
      console.error('Could not check investment plans:', err.message);
      return;
    }

    if (row && row.total === 0) {
      const stmt = db.prepare(`
        INSERT INTO plans
        (name, category, description, minimum_amount, risk_level, term)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        'Core Wealth',
        'Managed portfolios',
        'A portfolio category overview. Product terms and execution require an approved provider.',
        100,
        'To be assessed',
        'To be confirmed'
      );

      stmt.run(
        'Global Markets',
        'Equities',
        'Explore equity investment information. No trades are placed by this platform.',
        250,
        'To be assessed',
        'To be confirmed'
      );

      stmt.run(
        'Fixed Income',
        'Bonds',
        'Fixed-income information and plan administration placeholder.',
        500,
        'To be assessed',
        'To be confirmed'
      );

      stmt.finalize((error) => {
        if (error) {
          console.error('Could not create default plans:', error.message);
        } else {
          console.log('Default investment plans created.');
        }
      });
    }
  });

});

module.exports = db;
