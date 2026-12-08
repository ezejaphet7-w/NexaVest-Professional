
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');

const db = require('./database');
const authRoutes = require('./auth');
const investmentRoutes = require('./investment-routes');
const { authenticate, adminOnly } = require('./middleware');
const newsRoutes = require('./news-routes');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 48) {
  console.error('JWT_SECRET must contain at least 48 characters.');
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;

app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:3000'
}));

app.use(express.json({ limit: '20kb' }));
app.use('/uploads', express.static(__dirname + '/uploads'));

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false
}));

// PAYMENT DATABASE SUPPORT
db.run(`CREATE TABLE IF NOT EXISTS wallet_balances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  asset TEXT NOT NULL,
  balance REAL NOT NULL DEFAULT 0,
  UNIQUE(user_id, asset)
)`);

db.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_deposit_tx_hash
  ON deposits(transaction_hash)
  WHERE transaction_hash IS NOT NULL AND transaction_hash != ''`);

// GENERAL HELPERS
function audit(actor, action, details) {
  db.run(
    'INSERT INTO audit_logs (actor_id,action,details) VALUES (?,?,?)',
    [actor, action, details || '']
  );
}

function positiveAmount(value) {
  const amount = Number(value);

  return Number.isFinite(amount) && amount > 0 && amount <= 1000000000
    ? amount
    : null;
}

function normalizeAsset(value) {
  return String(value || '').trim().toUpperCase();
}

// CREATE INITIAL ADMIN ACCOUNT
// An administrator is created only when secure credentials are explicitly set.
function seedAdmin(done) {
  const username = String(process.env.ADMIN_USERNAME || '').trim();
  const password = String(process.env.ADMIN_PASSWORD || '');
  const email = String(process.env.ADMIN_EMAIL || 'admin@nexavest.local').trim().toLowerCase();

  if (!username || password.length < 16) {
    console.log('Admin seeding skipped: set ADMIN_USERNAME and an ADMIN_PASSWORD of at least 16 characters if a new admin must be created.');
    return done();
  }

  db.get(
    'SELECT id FROM users WHERE username = ? COLLATE NOCASE',
    [username],
    async (err, row) => {
      if (err) {
        console.error('Admin setup failed:', err.message);
        return done(err);
      }
      if (row) return done();

      try {
        const hash = await bcrypt.hash(password, 12);
        db.run(
          `INSERT INTO users
           (first_name, last_name, username, email, password, role)
           VALUES (?, ?, ?, ?, ?, ?)`,
          ['NexaVest', 'Administrator', username, email, hash, 'admin'],
          function(insertError) {
            if (insertError) {
              console.error('Admin setup failed:', insertError.message);
              return done(insertError);
            }
            console.log('Initial administrator account created.');
            done();
          }
        );
      } catch (error) {
        console.error('Admin setup failed:', error.message);
        done(error);
      }
    }
  );
}

// BASIC ROUTES
app.get('/', (req, res) => {
  res.json({
    name: 'NexaVest',
    message: 'Platform API is running.'
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'NexaVest API is operational.'
  });
});

// AUTHENTICATION ROUTES
app.use('/api/auth', authRoutes);

// CURRENT USER PROFILE
app.get('/api/auth/me', authenticate, (req, res) => {
  const u = req.user;

  res.json({
    success: true,
    user: {
      id: u.id,
      firstName: u.first_name,
      lastName: u.last_name,
      username: u.username,
      email: u.email,
      role: u.role,
      status: u.status,
      createdAt: u.created_at
    }
  });
});

// INVESTMENT AND TRADE ROUTES
// This module contains the customer and admin investment features.
app.use('/api', investmentRoutes);
app.use('/api', newsRoutes);

// INVESTMENT PLANS
app.get('/api/plans', authenticate, (req, res) => {
  db.all(
    "SELECT * FROM plans WHERE status='active' ORDER BY id DESC",
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load plans.'
        });
      }

      res.json({ success: true, plans: rows });
    }
  );
});

// CUSTOMER PAYMENT METHODS
app.get('/api/payment-methods', authenticate, (req, res) => {
  db.all(
    `SELECT id,asset,network,wallet_address,instructions
     FROM payment_methods
     WHERE status='active'
     ORDER BY asset ASC`,
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load payment methods.'
        });
      }

      res.json({ success: true, paymentMethods: rows });
    }
  );
});

// CUSTOMER WALLET BALANCES
app.get('/api/wallet/balances', authenticate, (req, res) => {
  db.all(
    `SELECT asset,balance
     FROM wallet_balances
     WHERE user_id=?
     ORDER BY asset`,
    [req.user.id],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load wallet balances.'
        });
      }

      res.json({ success: true, balances: rows });
    }
  );
});

// CUSTOMER SUBMITS A DEPOSIT
app.post('/api/deposits', authenticate, (req, res) => {
  const methodId = Number(req.body.payment_method_id);
  const amount = positiveAmount(req.body.amount);
  const transactionHash = String(req.body.transaction_hash || '').trim();
  const proofUrl = String(req.body.proof_url || '').trim();

  if (!Number.isInteger(methodId) || methodId < 1 || !amount || !transactionHash) {
    return res.status(400).json({
      success: false,
      message: 'Select a payment method and provide a valid amount and transaction hash.'
    });
  }

  if (transactionHash.length > 200 || proofUrl.length > 1000) {
    return res.status(400).json({
      success: false,
      message: 'Payment information is too long.'
    });
  }

  db.get(
    `SELECT * FROM payment_methods
     WHERE id=? AND status='active'`,
    [methodId],
    (err, method) => {
      if (err || !method) {
        return res.status(404).json({
          success: false,
          message: 'Payment method is unavailable.'
        });
      }

      db.run(
        `INSERT INTO deposits
        (user_id,payment_method_id,asset,network,amount,transaction_hash,proof_url)
        VALUES (?,?,?,?,?,?,?)`,
        [
          req.user.id,
          method.id,
          method.asset,
          method.network,
          amount,
          transactionHash,
          proofUrl
        ],
        function(error) {
          if (error) {
            if (error.message.includes('UNIQUE')) {
              return res.status(409).json({
                success: false,
                message: 'This transaction hash has already been submitted.'
              });
            }

            return res.status(500).json({
              success: false,
              message: 'Could not submit deposit.'
            });
          }

          audit(
            req.user.id,
            'DEPOSIT_SUBMITTED',
            'Deposit #' + this.lastID
          );

          res.status(201).json({
            success: true,
            message: 'Deposit submitted. It is awaiting payment verification.',
            depositId: this.lastID
          });
        }
      );
    }
  );
});

// CUSTOMER DEPOSIT HISTORY
app.get('/api/deposits', authenticate, (req, res) => {
  db.all(
    `SELECT d.*, p.wallet_address
     FROM deposits d
     LEFT JOIN payment_methods p ON p.id=d.payment_method_id
     WHERE d.user_id=?
     ORDER BY d.id DESC`,
    [req.user.id],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load deposits.'
        });
      }

      res.json({ success: true, deposits: rows });
    }
  );
});

// ADMIN PAYMENT METHOD MANAGEMENT
app.get('/api/admin/payment-methods', authenticate, adminOnly, (req, res) => {
  db.all(
    'SELECT * FROM payment_methods ORDER BY id DESC',
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load payment methods.'
        });
      }

      res.json({ success: true, paymentMethods: rows });
    }
  );
});

app.post('/api/admin/payment-methods', authenticate, adminOnly, (req, res) => {
  const asset = normalizeAsset(req.body.asset);
  const network = String(req.body.network || '').trim();
  const address = String(req.body.wallet_address || '').trim();
  const instructions = String(req.body.instructions || '').trim();

  if (
    !/^[A-Z0-9]{2,15}$/.test(asset) ||
    !network ||
    !address ||
    network.length > 80 ||
    address.length > 250 ||
    instructions.length > 1000
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter a valid asset, network and wallet address.'
    });
  }

  db.run(
    `INSERT INTO payment_methods
    (asset,network,wallet_address,instructions)
    VALUES (?,?,?,?)`,
    [asset, network, address, instructions],
    function(err) {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not add payment method.'
        });
      }

      audit(
        req.user.id,
        'PAYMENT_METHOD_CREATED',
        asset + ' on ' + network
      );

      res.status(201).json({
        success: true,
        message: 'Payment method added.',
        id: this.lastID
      });
    }
  );
});

app.patch('/api/admin/payment-methods/:id', authenticate, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const asset = normalizeAsset(req.body.asset);
  const network = String(req.body.network || '').trim();
  const address = String(req.body.wallet_address || '').trim();
  const instructions = String(req.body.instructions || '').trim();
  const status = req.body.status;

  if (
    !Number.isInteger(id) ||
    id < 1 ||
    !/^[A-Z0-9]{2,15}$/.test(asset) ||
    !network ||
    !address ||
    !['active', 'inactive'].includes(status) ||
    network.length > 80 ||
    address.length > 250 ||
    instructions.length > 1000
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter valid payment method details and status.'
    });
  }

  db.run(
    `UPDATE payment_methods
     SET asset=?,network=?,wallet_address=?,instructions=?,
     status=?,updated_at=CURRENT_TIMESTAMP
     WHERE id=?`,
    [asset, network, address, instructions, status, id],
    function(err) {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not update payment method.'
        });
      }

      if (!this.changes) {
        return res.status(404).json({
          success: false,
          message: 'Payment method not found.'
        });
      }

      audit(req.user.id, 'PAYMENT_METHOD_UPDATED', 'Method #' + id);

      res.json({
        success: true,
        message: 'Payment method updated.'
      });
    }
  );
});

// ADMIN VIEW ALL DEPOSITS
app.get('/api/admin/deposits', authenticate, adminOnly, (req, res) => {
  db.all(
    `SELECT d.*,u.first_name,u.last_name,u.email,u.username
     FROM deposits d
     JOIN users u ON u.id=d.user_id
     ORDER BY d.id DESC`,
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load deposit requests.'
        });
      }

      res.json({ success: true, deposits: rows });
    }
  );
});

// ADMIN APPROVES OR REJECTS DEPOSITS
app.patch('/api/admin/deposits/:id/review', authenticate, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const status = req.body.status;
  const note = String(req.body.admin_note || '').trim();

  if (
    !Number.isInteger(id) ||
    id < 1 ||
    !['approved', 'rejected'].includes(status)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid deposit review.'
    });
  }

  db.serialize(() => {
    db.run('BEGIN IMMEDIATE', (beginError) => {
      if (beginError) {
        return res.status(500).json({
          success: false,
          message: 'Could not begin deposit review.'
        });
      }

      db.get(
        'SELECT * FROM deposits WHERE id=?',
        [id],
        (err, deposit) => {
          if (err || !deposit || deposit.status !== 'pending') {
            return db.run('ROLLBACK', () => {
              res.status(409).json({
                success: false,
                message: 'Deposit not found or already reviewed.'
              });
            });
          }

          db.run(
            `UPDATE deposits
             SET status=?,admin_note=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP
             WHERE id=? AND status='pending'`,
            [status, note, req.user.id, id],
            function(updateError) {
              if (updateError || !this.changes) {
                return db.run('ROLLBACK', () => {
                  res.status(500).json({
                    success: false,
                    message: 'Could not review deposit.'
                  });
                });
              }

              function finishReview() {
                db.run('COMMIT', (commitError) => {
                  if (commitError) {
                    return db.run('ROLLBACK', () => {
                      res.status(500).json({
                        success: false,
                        message: 'Could not complete deposit review.'
                      });
                    });
                  }

                  audit(
                    req.user.id,
                    'DEPOSIT_' + status.toUpperCase(),
                    'Deposit #' + id
                  );

                  res.json({
                    success: true,
                    message: status === 'approved'
                      ? 'Deposit approved and customer balance credited.'
                      : 'Deposit rejected.'
                  });
                });
              }

              if (status === 'approved') {
                db.run(
                  `INSERT OR IGNORE INTO wallet_balances
                   (user_id,asset,balance) VALUES (?,?,0)`,
                  [deposit.user_id, deposit.asset],
                  (insertError) => {
                    if (insertError) {
                      return db.run('ROLLBACK', () => {
                        res.status(500).json({
                          success: false,
                          message: 'Could not create customer wallet.'
                        });
                      });
                    }

                    db.run(
                      `UPDATE wallet_balances
                       SET balance=balance+?
                       WHERE user_id=? AND asset=?`,
                      [deposit.amount, deposit.user_id, deposit.asset],
                      (balanceError) => {
                        if (balanceError) {
                          return db.run('ROLLBACK', () => {
                            res.status(500).json({
                              success: false,
                              message: 'Could not credit customer wallet.'
                            });
                          });
                        }

                        db.run(
                          `INSERT INTO wallet_transactions
                           (user_id,type,asset,amount,reference,status)
                           VALUES (?,?,?,?,?,'completed')`,
                          [
                            deposit.user_id,
                            'deposit',
                            deposit.asset,
                            deposit.amount,
                            'DEPOSIT-' + id
                          ],
                          (transactionError) => {
                            if (transactionError) {
                              return db.run('ROLLBACK', () => {
                                res.status(500).json({
                                  success: false,
                                  message: 'Could not record wallet transaction.'
                                });
                              });
                            }

                            finishReview();
                          }
                        );
                      }
                    );
                  }
                );
              } else {
                finishReview();
              }
            }
          );
        }
      );
    });
  });
});

// CUSTOMER WITHDRAWAL REQUEST
app.post('/api/withdrawals', authenticate, (req, res) => {
  const asset = normalizeAsset(req.body.asset);
  const network = String(req.body.network || '').trim();
  const address = String(req.body.destination_address || '').trim();
  const amount = positiveAmount(req.body.amount);

  if (
    !/^[A-Z0-9]{2,15}$/.test(asset) ||
    !network ||
    !address ||
    !amount ||
    network.length > 80 ||
    address.length > 250
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter a valid asset, network, destination address and amount.'
    });
  }

  db.serialize(() => {
    db.run('BEGIN IMMEDIATE', (beginError) => {
      if (beginError) {
        return res.status(500).json({
          success: false,
          message: 'Could not start withdrawal request.'
        });
      }

      db.get(
        'SELECT balance FROM wallet_balances WHERE user_id=? AND asset=?',
        [req.user.id, asset],
        (err, wallet) => {
          if (err || !wallet || wallet.balance < amount) {
            return db.run('ROLLBACK', () => {
              res.status(400).json({
                success: false,
                message: 'Insufficient available balance.'
              });
            });
          }

          db.run(
            `UPDATE wallet_balances
             SET balance=balance-?
             WHERE user_id=? AND asset=? AND balance>=?`,
            [amount, req.user.id, asset, amount],
            function(balanceError) {
              if (balanceError || !this.changes) {
                return db.run('ROLLBACK', () => {
                  res.status(400).json({
                    success: false,
                    message: 'Insufficient available balance.'
                  });
                });
              }

              db.run(
                `INSERT INTO withdrawals
                 (user_id,asset,network,amount,destination_address)
                 VALUES (?,?,?,?,?)`,
                [req.user.id, asset, network, amount, address],
                function(insertError) {
                  if (insertError) {
                    return db.run('ROLLBACK', () => {
                      res.status(500).json({
                        success: false,
                        message: 'Could not create withdrawal.'
                      });
                    });
                  }

                  const withdrawalId = this.lastID;

                  db.run(
                    `INSERT INTO wallet_transactions
                     (user_id,type,asset,amount,reference,status)
                     VALUES (?,?,?,?,?,'pending')`,
                    [
                      req.user.id,
                      'withdrawal',
                      asset,
                      amount,
                      'WITHDRAWAL-' + withdrawalId
                    ],
                    (transactionError) => {
                      if (transactionError) {
                        return db.run('ROLLBACK', () => {
                          res.status(500).json({
                            success: false,
                            message: 'Could not record withdrawal.'
                          });
                        });
                      }

                      db.run('COMMIT', (commitError) => {
                        if (commitError) {
                          return db.run('ROLLBACK', () => {
                            res.status(500).json({
                              success: false,
                              message: 'Could not save withdrawal.'
                            });
                          });
                        }

                        audit(
                          req.user.id,
                          'WITHDRAWAL_SUBMITTED',
                          'Withdrawal #' + withdrawalId
                        );

                        res.status(201).json({
                          success: true,
                          message: 'Withdrawal request submitted. Funds are reserved pending review.',
                          withdrawalId
                        });
                      });
                    }
                  );
                }
              );
            }
          );
        }
      );
    });
  });
});

// CUSTOMER WITHDRAWAL HISTORY
app.get('/api/withdrawals', authenticate, (req, res) => {
  db.all(
    'SELECT * FROM withdrawals WHERE user_id=? ORDER BY id DESC',
    [req.user.id],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load withdrawals.'
        });
      }

      res.json({ success: true, withdrawals: rows });
    }
  );
});

// ADMIN VIEW WITHDRAWALS
app.get('/api/admin/withdrawals', authenticate, adminOnly, (req, res) => {
  db.all(
    `SELECT w.*,u.first_name,u.last_name,u.email,u.username
     FROM withdrawals w
     JOIN users u ON u.id=w.user_id
     ORDER BY w.id DESC`,
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load withdrawals.'
        });
      }

      res.json({ success: true, withdrawals: rows });
    }
  );
});

// ADMIN REVIEWS WITHDRAWALS
app.patch('/api/admin/withdrawals/:id/review', authenticate, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const status = req.body.status;
  const note = String(req.body.admin_note || '').trim();

  if (
    !Number.isInteger(id) ||
    id < 1 ||
    !['approved', 'rejected', 'completed'].includes(status)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid withdrawal review.'
    });
  }

  db.serialize(() => {
    db.run('BEGIN IMMEDIATE', (beginError) => {
      if (beginError) {
        return res.status(500).json({
          success: false,
          message: 'Could not begin withdrawal review.'
        });
      }

      db.get(
        'SELECT * FROM withdrawals WHERE id=?',
        [id],
        (err, withdrawal) => {
          if (err || !withdrawal) {
            return db.run('ROLLBACK', () => {
              res.status(404).json({
                success: false,
                message: 'Withdrawal not found.'
              });
            });
          }

          const validTransition =
            (withdrawal.status === 'pending' &&
              ['approved', 'rejected'].includes(status)) ||
            (withdrawal.status === 'approved' &&
              ['completed', 'rejected'].includes(status));

          if (!validTransition) {
            return db.run('ROLLBACK', () => {
              res.status(409).json({
                success: false,
                message: 'This withdrawal has already been processed or the requested status change is invalid.'
              });
            });
          }

          function updateWithdrawal() {
            db.run(
              `UPDATE withdrawals
               SET status=?,admin_note=?,processed_by=?,processed_at=CURRENT_TIMESTAMP
               WHERE id=?`,
              [status, note, req.user.id, id],
              function(updateError) {
                if (updateError || !this.changes) {
                  return db.run('ROLLBACK', () => {
                    res.status(500).json({
                      success: false,
                      message: 'Could not update withdrawal.'
                    });
                  });
                }

                db.run(
                  `UPDATE wallet_transactions
                   SET status=?
                   WHERE reference=?`,
                  [
                    status === 'completed' ? 'completed' : status,
                    'WITHDRAWAL-' + id
                  ],
                  (transactionError) => {
                    if (transactionError) {
                      return db.run('ROLLBACK', () => {
                        res.status(500).json({
                          success: false,
                          message: 'Could not update transaction history.'
                        });
                      });
                    }

                    db.run('COMMIT', (commitError) => {
                      if (commitError) {
                        return db.run('ROLLBACK', () => {
                          res.status(500).json({
                            success: false,
                            message: 'Could not finish withdrawal review.'
                          });
                        });
                      }

                      audit(
                        req.user.id,
                        'WITHDRAWAL_' + status.toUpperCase(),
                        'Withdrawal #' + id
                      );

                      res.json({
                        success: true,
                        message: status === 'approved'
                          ? 'Withdrawal approved. Funds remain reserved until marked completed.'
                          : status === 'completed'
                            ? 'Withdrawal marked completed. Ensure the transfer has actually been sent.'
                            : 'Withdrawal rejected and reserved funds returned.'
                      });
                    });
                  }
                );
              }
            );
          }

          if (status === 'rejected') {
            db.run(
              `INSERT OR IGNORE INTO wallet_balances
               (user_id,asset,balance) VALUES (?,?,0)`,
              [withdrawal.user_id, withdrawal.asset],
              (insertError) => {
                if (insertError) {
                  return db.run('ROLLBACK', () => {
                    res.status(500).json({
                      success: false,
                      message: 'Could not restore customer balance.'
                    });
                  });
                }

                db.run(
                  `UPDATE wallet_balances
                   SET balance=balance+?
                   WHERE user_id=? AND asset=?`,
                  [withdrawal.amount, withdrawal.user_id, withdrawal.asset],
                  (refundError) => {
                    if (refundError) {
                      return db.run('ROLLBACK', () => {
                        res.status(500).json({
                          success: false,
                          message: 'Could not return reserved funds.'
                        });
                      });
                    }

                    updateWithdrawal();
                  }
                );
              }
            );
          } else {
            updateWithdrawal();
          }
        }
      );
    });
  });
});

// CUSTOMER TRANSACTION HISTORY
app.get('/api/wallet/transactions', authenticate, (req, res) => {
  db.all(
    `SELECT * FROM wallet_transactions
     WHERE user_id=?
     ORDER BY id DESC`,
    [req.user.id],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load transactions.'
        });
      }

      res.json({ success: true, transactions: rows });
    }
  );
});

// ADMIN SUMMARY
app.get('/api/admin/summary', authenticate, adminOnly, (req, res) => {
  db.get(
    `SELECT
      (SELECT COUNT(*) FROM users WHERE role='customer') AS customers,
      (SELECT COUNT(*) FROM users WHERE role='admin') AS administrators,
      (SELECT COUNT(*) FROM plans) AS plans,
      (SELECT COUNT(*) FROM users WHERE status='active') AS activeAccounts,
      (SELECT COUNT(*) FROM deposits WHERE status='pending') AS pendingDeposits,
      (SELECT COUNT(*) FROM withdrawals WHERE status='pending') AS pendingWithdrawals`,
    [],
    (err, stats) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load summary.'
        });
      }

      res.json({ success: true, stats });
    }
  );
});

// ADMIN CUSTOMER MANAGEMENT
app.get('/api/admin/users', authenticate, adminOnly, (req, res) => {
  db.all(
    `SELECT id,first_name,last_name,username,email,role,status,created_at
     FROM users ORDER BY created_at DESC`,
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load users.'
        });
      }

      res.json({ success: true, users: rows });
    }
  );
});

// ADMIN SUSPENDS OR REACTIVATES CUSTOMER
app.patch('/api/admin/users/:id/status', authenticate, adminOnly, (req, res) => {
  const status = req.body.status;

  if (!['active', 'suspended'].includes(status)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid account status.'
    });
  }

  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({
      success: false,
      message: 'You cannot change your own account status.'
    });
  }

  db.run(
    "UPDATE users SET status=? WHERE id=? AND role='customer'",
    [status, req.params.id],
    function(err) {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not update account.'
        });
      }

      if (!this.changes) {
        return res.status(404).json({
          success: false,
          message: 'Customer account not found.'
        });
      }

      audit(
        req.user.id,
        'CUSTOMER_STATUS_CHANGED',
        'User ' + req.params.id + ' set to ' + status
      );

      res.json({
        success: true,
        message: 'Account status updated.'
      });
    }
  );
});

// ADMIN INVESTMENT PLAN MANAGEMENT
app.get('/api/admin/plans', authenticate, adminOnly, (req, res) => {
  db.all(
    'SELECT * FROM plans ORDER BY id DESC',
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load plans.'
        });
      }

      res.json({ success: true, plans: rows });
    }
  );
});

app.post('/api/admin/plans', authenticate, adminOnly, (req, res) => {
  const p = req.body || {};

  if (
    !p.name ||
    !p.category ||
    !p.description ||
    !Number.isFinite(Number(p.minimum_amount)) ||
    Number(p.minimum_amount) < 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter a plan name, category, description and valid minimum amount.'
    });
  }

  db.run(
    `INSERT INTO plans
     (name,category,description,minimum_amount,risk_level,term,status)
     VALUES (?,?,?,?,?,?,?)`,
    [
      p.name,
      p.category,
      p.description,
      Number(p.minimum_amount),
      p.risk_level || 'Not rated',
      p.term || 'To be confirmed',
      'active'
    ],
    function(err) {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not create plan.'
        });
      }

      audit(req.user.id, 'PLAN_CREATED', p.name);

      res.status(201).json({
        success: true,
        message: 'Plan created.',
        id: this.lastID
      });
    }
  );
});

// ADMIN ACTIVATES OR DEACTIVATES PLANS
app.patch('/api/admin/plans/:id/status', authenticate, adminOnly, (req, res) => {
  const status = req.body.status;

  if (!['active', 'inactive'].includes(status)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid plan status.'
    });
  }

  db.run(
    'UPDATE plans SET status=? WHERE id=?',
    [status, req.params.id],
    function(err) {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not update plan.'
        });
      }

      if (!this.changes) {
        return res.status(404).json({
          success: false,
          message: 'Plan not found.'
        });
      }

      audit(
        req.user.id,
        'PLAN_STATUS_CHANGED',
        'Plan ' + req.params.id + ' set to ' + status
      );

      res.json({
        success: true,
        message: 'Plan updated.'
      });
    }
  );
});

// ADMIN AUDIT HISTORY
app.get('/api/admin/audit', authenticate, adminOnly, (req, res) => {
  db.all(
    `SELECT audit_logs.*,users.email AS actor_email
     FROM audit_logs
     LEFT JOIN users ON users.id=audit_logs.actor_id
     ORDER BY audit_logs.id DESC LIMIT 100`,
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Could not load audit records.'
        });
      }

      res.json({ success: true, logs: rows });
    }
  );
});

// UNKNOWN ROUTE
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint not found.'
  });
});

// ERROR HANDLER
app.use((err, req, res, next) => {
  console.error(err.message);

  res.status(500).json({
    success: false,
    message: 'An unexpected server error occurred.'
  });
});

// START SERVER ONLY AFTER POSTGRESQL SCHEMA IS READY
db.ready.then(() => {
  seedAdmin((seedError) => {
    if (seedError) {
      console.error('Administrator setup warning:', seedError.message);
    }
    app.listen(PORT, () => {
      console.log('NexaVest API listening on port ' + PORT);
    });
  });
}).catch((error) => {
  console.error('NexaVest database initialization failed:', error.message);
  process.exit(1);
});


