
const express = require('express');
const db = require('./database');
const { authenticate, adminOnly } = require('./middleware');

const router = express.Router();

const SUPPORT_EMAIL = 'tradebroker059@gmail.com';

// --------------------------------------------------
// DATABASE TABLES
// --------------------------------------------------

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS investments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      plan_id INTEGER,
      name TEXT NOT NULL,
      amount REAL NOT NULL,
      asset TEXT NOT NULL DEFAULT 'USD',
      current_value REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      start_date TEXT,
      maturity_date TEXT,
      admin_note TEXT DEFAULT '',
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS trades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      investment_id INTEGER,
      symbol TEXT NOT NULL,
      side TEXT NOT NULL,
      quantity REAL NOT NULL,
      entry_price REAL NOT NULL,
      exit_price REAL,
      fees REAL NOT NULL DEFAULT 0,
      profit_loss REAL,
      status TEXT NOT NULL DEFAULT 'open',
      admin_note TEXT DEFAULT '',
      opened_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      closed_at DATETIME,
      created_by INTEGER,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS wallet_admin_adjustments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      admin_id INTEGER NOT NULL,
      asset TEXT NOT NULL,
      amount REAL NOT NULL,
      reason TEXT NOT NULL,
      reference TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS investment_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      reference TEXT NOT NULL UNIQUE,
      investment_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_investments_user
    ON investments(user_id)
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_trades_user
    ON trades(user_id)
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_trades_investment
    ON trades(investment_id)
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_investment_requests_user
    ON investment_requests(user_id)
  `);
});

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function amountValue(value) {
  const amount = Number(value);

  return Number.isFinite(amount) &&
    amount > 0 &&
    amount <= 1000000000
    ? amount
    : null;
}

function nonNegative(value) {
  const number = Number(value);

  return Number.isFinite(number) &&
    number >= 0 &&
    number <= 1000000000
    ? number
    : null;
}

function assetValue(value) {
  const asset = String(value || 'USD').trim().toUpperCase();

  return /^[A-Z0-9]{2,15}$/.test(asset) ? asset : null;
}

function audit(actorId, action, details) {
  db.run(
    `INSERT INTO audit_logs (actor_id, action, details)
     VALUES (?, ?, ?)`,
    [actorId, action, details || ''],
    (err) => {
      if (err) console.error('Audit log error:', err.message);
    }
  );
}

function validDate(value) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date.toISOString();
}

function rollback(res, status, message) {
  db.run('ROLLBACK', () => {
    if (!res.headersSent) {
      res.status(status).json({
        success: false,
        message
      });
    }
  });
}

// --------------------------------------------------
// PLATFORM CONTACT
// --------------------------------------------------

router.get('/contact', (req, res) => {
  res.json({
    success: true,
    supportEmail: SUPPORT_EMAIL,
    depositInstructions:
      'For private bank-transfer details and payment enquiries, contact NexaVest support by email.'
  });
});

// --------------------------------------------------
// CUSTOMER: AVAILABLE INVESTMENT WALLET BALANCES
// --------------------------------------------------

router.get('/investment-wallets', authenticate, (req, res) => {
  db.all(
    `SELECT asset, balance
     FROM wallet_balances
     WHERE user_id = ?
     AND balance > 0
     ORDER BY asset ASC`,
    [req.user.id],
    (err, rows) => {
      if (err) {
        console.error('Investment wallet error:', err.message);

        return res.status(500).json({
          success: false,
          message: 'Could not load your available wallets.'
        });
      }

      res.json({
        success: true,
        balances: rows
      });
    }
  );
});

// --------------------------------------------------
// CUSTOMER: CREATE INVESTMENT USING SELECTED ASSET
// --------------------------------------------------

router.post('/investments', authenticate, (req, res) => {
  const userId = Number(req.user.id);
  const planId = Number(req.body.plan_id);
  const amount = amountValue(req.body.amount);
  const asset = assetValue(req.body.asset);
  const reference = String(req.body.reference || '').trim();

  if (
    !Number.isInteger(userId) ||
    userId < 1 ||
    !Number.isInteger(planId) ||
    planId < 1 ||
    !amount ||
    !asset ||
    !reference ||
    reference.length < 8 ||
    reference.length > 100 ||
    !/^[A-Za-z0-9_-]+$/.test(reference)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter a valid plan, amount, wallet asset and transaction reference.'
    });
  }

  db.serialize(() => {
    db.run('BEGIN IMMEDIATE', (beginError) => {
      if (beginError) {
        console.error('Investment transaction error:', beginError.message);

        return res.status(500).json({
          success: false,
          message: 'Could not start your investment. Please try again.'
        });
      }

      db.get(
        `SELECT id, role, status
         FROM users
         WHERE id = ?`,
        [userId],
        (userError, user) => {
          if (userError || !user) {
            return rollback(res, 404, 'Customer account not found.');
          }

          if (user.role !== 'customer' || user.status !== 'active') {
            return rollback(res, 403, 'Your account is not permitted to invest.');
          }

          db.get(
            `SELECT id, name, minimum_amount, status
             FROM plans
             WHERE id = ?`,
            [planId],
            (planError, plan) => {
              if (planError || !plan) {
                return rollback(res, 404, 'Investment plan not found.');
              }

              if (String(plan.status).toLowerCase() !== 'active') {
                return rollback(res, 400, 'This investment plan is not currently active.');
              }

              const minimumAmount = Number(plan.minimum_amount);

              if (
                !Number.isFinite(minimumAmount) ||
                minimumAmount < 0 ||
                amount < minimumAmount
              ) {
                return rollback(
                  res,
                  400,
                  'The minimum investment for this plan is ' +
                  minimumAmount + ' ' + asset + '.'
                );
              }

              // Prevent duplicate investment requests.
              db.get(
                `SELECT investment_id
                 FROM investment_requests
                 WHERE user_id = ? AND reference = ?`,
                [userId, reference],
                (referenceError, existingRequest) => {
                  if (referenceError) {
                    return rollback(
                      res,
                      500,
                      'Could not verify your investment reference.'
                    );
                  }

                  if (existingRequest) {
                    db.get(
                      `SELECT id, plan_id, name, amount, asset,
                              current_value, status, created_at
                       FROM investments
                       WHERE id = ? AND user_id = ?`,
                      [existingRequest.investment_id, userId],
                      (existingError, existingInvestment) => {
                        if (existingError || !existingInvestment) {
                          return rollback(
                            res,
                            500,
                            'Existing investment record could not be loaded.'
                          );
                        }

                        // Do not allow a reused reference for a different request.
                        if (
                          Number(existingInvestment.plan_id) !== planId ||
                          Number(existingInvestment.amount) !== amount ||
                          String(existingInvestment.asset).toUpperCase() !== asset
                        ) {
                          return rollback(
                            res,
                            409,
                            'This reference has already been used for a different investment.'
                          );
                        }

                        db.run('COMMIT', (commitError) => {
                          if (commitError) {
                            return rollback(
                              res,
                              500,
                              'Could not confirm your investment.'
                            );
                          }

                          res.json({
                            success: true,
                            duplicate: true,
                            message: 'This investment request was already processed.',
                            investment: existingInvestment
                          });
                        });
                      }
                    );

                    return;
                  }

                  // Create the selected wallet if it does not exist.
                  db.run(
                    `INSERT OR IGNORE INTO wallet_balances
                     (user_id, asset, balance)
                     VALUES (?, ?, 0)`,
                    [userId, asset],
                    (walletCreateError) => {
                      if (walletCreateError) {
                        return rollback(
                          res,
                          500,
                          'Could not access your ' + asset + ' wallet.'
                        );
                      }

                      // Read the balance of the selected asset only.
                      db.get(
                        `SELECT balance
                         FROM wallet_balances
                         WHERE user_id = ? AND asset = ?`,
                        [userId, asset],
                        (balanceError, wallet) => {
                          if (balanceError || !wallet) {
                            return rollback(
                              res,
                              500,
                              'Could not read your ' + asset + ' wallet balance.'
                            );
                          }

                          const balance = Number(wallet.balance);

                          if (!Number.isFinite(balance) || balance < amount) {
                            return rollback(
                              res,
                              400,
                              'Insufficient ' + asset +
                              ' wallet balance. Please fund your wallet.'
                            );
                          }

                          // Debit only the selected asset.
                          db.run(
                            `UPDATE wallet_balances
                             SET balance = balance - ?
                             WHERE user_id = ?
                             AND asset = ?
                             AND balance >= ?`,
                            [amount, userId, asset, amount],
                            function(debitError) {
                              if (debitError || this.changes !== 1) {
                                return rollback(
                                  res,
                                  400,
                                  'Your wallet balance has changed. Please try again.'
                                );
                              }

                              // Create the investment using the same asset.
                              db.run(
                                `INSERT INTO investments
                                 (
                                   user_id,
                                   plan_id,
                                   name,
                                   amount,
                                   asset,
                                   current_value,
                                   status,
                                   start_date,
                                   created_by
                                 )
                                 VALUES (?, ?, ?, ?, ?, ?, 'active', CURRENT_TIMESTAMP, ?)`,
                                [
                                  userId,
                                  plan.id,
                                  plan.name,
                                  amount,
                                  asset,
                                  amount,
                                  userId
                                ],
                                function(investmentError) {
                                  if (investmentError) {
                                    console.error(
                                      'Investment creation error:',
                                      investmentError.message
                                    );

                                    return rollback(
                                      res,
                                      500,
                                      'Could not create your investment record.'
                                    );
                                  }

                                  const investmentId = this.lastID;

                                  db.run(
                                    `INSERT INTO investment_requests
                                     (user_id, reference, investment_id)
                                     VALUES (?, ?, ?)`,
                                    [userId, reference, investmentId],
                                    (requestError) => {
                                      if (requestError) {
                                        return rollback(
                                          res,
                                          500,
                                          'Could not save your investment reference.'
                                        );
                                      }

                                      // Record the debit in the same asset.
                                      db.run(
                                        `INSERT INTO wallet_transactions
                                         (user_id, type, asset, amount, reference, status)
                                         VALUES (?, 'investment_debit', ?, ?, ?, 'completed')`,
                                        [
                                          userId,
                                          asset,
                                          amount,
                                          'INVESTMENT-' + reference
                                        ],
                                        (transactionError) => {
                                          if (transactionError) {
                                            console.error(
                                              'Investment transaction error:',
                                              transactionError.message
                                            );

                                            return rollback(
                                              res,
                                              500,
                                              'Could not record your wallet transaction.'
                                            );
                                          }

                                          db.run('COMMIT', (commitError) => {
                                            if (commitError) {
                                              console.error(
                                                'Investment commit error:',
                                                commitError.message
                                              );

                                              return rollback(
                                                res,
                                                500,
                                                'Your investment could not be completed.'
                                              );
                                            }

                                            audit(
                                              userId,
                                              'CUSTOMER_INVESTMENT_CREATED',
                                              'Investment #' + investmentId +
                                              ', plan #' + plan.id +
                                              ', amount ' + amount +
                                              ' ' + asset
                                            );

                                            res.status(201).json({
                                              success: true,
                                              message: 'Your investment was successfully created.',
                                              investment: {
                                                id: investmentId,
                                                plan_id: plan.id,
                                                name: plan.name,
                                                amount,
                                                asset,
                                                current_value: amount,
                                                status: 'active'
                                              },
                                              walletBalance: balance - amount,
                                              walletAsset: asset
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
                        }
                      );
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

// --------------------------------------------------
// CUSTOMER INVESTMENT HISTORY
// --------------------------------------------------

router.get('/investments', authenticate, (req, res) => {
  db.all(
    `SELECT i.*, p.name AS plan_name
     FROM investments i
     LEFT JOIN plans p ON p.id = i.plan_id
     WHERE i.user_id = ?
     ORDER BY i.id DESC`,
    [req.user.id],
    (err, rows) => {
      if (err) {
        console.error('Customer investments error:', err.message);

        return res.status(500).json({
          success: false,
          message: 'Could not load investment records.'
        });
      }

      // Keep totals separate by asset. Never add BTC to USD or USDT.
      const summaryByAsset = {};

      rows.forEach((item) => {
        const asset = String(item.asset || 'USD').toUpperCase();

        if (!summaryByAsset[asset]) {
          summaryByAsset[asset] = {
            asset,
            totalInvested: 0,
            currentValue: 0,
            recordedProfitLoss: 0
          };
        }

        if (
          item.status === 'active' ||
          item.status === 'completed'
        ) {
          summaryByAsset[asset].totalInvested += Number(item.amount || 0);
          summaryByAsset[asset].currentValue += Number(item.current_value || 0);
        }
      });

      Object.keys(summaryByAsset).forEach((asset) => {
        summaryByAsset[asset].recordedProfitLoss =
          summaryByAsset[asset].currentValue -
          summaryByAsset[asset].totalInvested;
      });

      res.json({
        success: true,
        investments: rows,
        summaryByAsset: Object.values(summaryByAsset)
      });
    }
  );
});

// --------------------------------------------------
// CUSTOMER TRADE HISTORY
// --------------------------------------------------

router.get('/trades', authenticate, (req, res) => {
  db.all(
    `SELECT t.*, i.name AS investment_name
     FROM trades t
     LEFT JOIN investments i ON i.id = t.investment_id
     WHERE t.user_id = ?
     ORDER BY t.id DESC`,
    [req.user.id],
    (err, rows) => {
      if (err) {
        console.error('Customer trades error:', err.message);

        return res.status(500).json({
          success: false,
          message: 'Could not load trade records.'
        });
      }

      res.json({
        success: true,
        trades: rows
      });
    }
  );
});

// --------------------------------------------------
// ADMIN: VIEW ALL INVESTMENTS
// --------------------------------------------------

router.get('/admin/investments', authenticate, adminOnly, (req, res) => {
  db.all(
    `SELECT i.*,
            u.first_name,
            u.last_name,
            u.username,
            u.email,
            p.name AS plan_name
     FROM investments i
     JOIN users u ON u.id = i.user_id
     LEFT JOIN plans p ON p.id = i.plan_id
     ORDER BY i.id DESC`,
    [],
    (err, rows) => {
      if (err) {
        console.error('Admin investments error:', err.message);

        return res.status(500).json({
          success: false,
          message: 'Could not load investments.'
        });
      }

      res.json({
        success: true,
        investments: rows
      });
    }
  );
});

// --------------------------------------------------
// ADMIN: CREATE INVESTMENT
// --------------------------------------------------

router.post('/admin/investments', authenticate, adminOnly, (req, res) => {
  const userId = Number(req.body.user_id);
  const planId = req.body.plan_id ? Number(req.body.plan_id) : null;
  const name = String(req.body.name || '').trim();
  const amount = amountValue(req.body.amount);
  const asset = assetValue(req.body.asset);

  const currentValue =
    req.body.current_value === undefined
      ? amount
      : nonNegative(req.body.current_value);

  const status = String(req.body.status || 'active').toLowerCase();
  const startDate = validDate(req.body.start_date);
  const maturityDate = validDate(req.body.maturity_date);
  const note = String(req.body.admin_note || '').trim();

  if (
    !Number.isInteger(userId) ||
    userId < 1 ||
    !name ||
    name.length > 120 ||
    !amount ||
    !asset ||
    currentValue === null ||
    !['pending', 'active', 'completed', 'cancelled'].includes(status) ||
    (req.body.start_date && !startDate) ||
    (req.body.maturity_date && !maturityDate) ||
    note.length > 1000
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter valid customer, investment name, amount, asset and status.'
    });
  }

  if (planId !== null && (!Number.isInteger(planId) || planId < 1)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid investment plan.'
    });
  }

  db.get(
    `SELECT id FROM users
     WHERE id = ? AND role = 'customer'`,
    [userId],
    (userError, user) => {
      if (userError || !user) {
        return res.status(404).json({
          success: false,
          message: 'Customer account not found.'
        });
      }

      const insertInvestment = () => {
        db.run(
          `INSERT INTO investments
           (
             user_id, plan_id, name, amount, asset,
             current_value, status, start_date,
             maturity_date, admin_note, created_by
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            userId,
            planId,
            name,
            amount,
            asset,
            currentValue,
            status,
            startDate,
            maturityDate,
            note,
            req.user.id
          ],
          function(insertError) {
            if (insertError) {
              console.error('Create investment error:', insertError.message);

              return res.status(500).json({
                success: false,
                message: 'Could not create investment record.'
              });
            }

            audit(
              req.user.id,
              'INVESTMENT_CREATED',
              'Investment #' + this.lastID + ' for customer #' + userId
            );

            res.status(201).json({
              success: true,
              message: 'Investment record created.',
              investmentId: this.lastID
            });
          }
        );
      };

      if (planId !== null) {
        db.get(
          'SELECT id FROM plans WHERE id = ?',
          [planId],
          (planError, plan) => {
            if (planError || !plan) {
              return res.status(404).json({
                success: false,
                message: 'Selected investment plan was not found.'
              });
            }

            insertInvestment();
          }
        );
      } else {
        insertInvestment();
      }
    }
  );
});

// --------------------------------------------------
// ADMIN: UPDATE INVESTMENT
// --------------------------------------------------

router.patch('/admin/investments/:id', authenticate, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const currentValue = nonNegative(req.body.current_value);
  const status = String(req.body.status || '').toLowerCase();
  const note = String(req.body.admin_note || '').trim();

  if (
    !Number.isInteger(id) ||
    id < 1 ||
    currentValue === null ||
    !['pending', 'active', 'completed', 'cancelled'].includes(status) ||
    note.length > 1000
  ) {
    return res.status(400).json({
      success: false,
      message: 'Provide a valid current value, status and note.'
    });
  }

  db.run(
    `UPDATE investments
     SET current_value = ?,
         status = ?,
         admin_note = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [currentValue, status, note, id],
    function(err) {
      if (err) {
        console.error('Update investment error:', err.message);

        return res.status(500).json({
          success: false,
          message: 'Could not update investment.'
        });
      }

      if (!this.changes) {
        return res.status(404).json({
          success: false,
          message: 'Investment record not found.'
        });
      }

      audit(req.user.id, 'INVESTMENT_UPDATED', 'Investment #' + id);

      res.json({
        success: true,
        message: 'Investment record updated.'
      });
    }
  );
});

// --------------------------------------------------
// ADMIN: VIEW ALL TRADES
// --------------------------------------------------

router.get('/admin/trades', authenticate, adminOnly, (req, res) => {
  db.all(
    `SELECT t.*,
            u.first_name,
            u.last_name,
            u.username,
            u.email,
            i.name AS investment_name
     FROM trades t
     JOIN users u ON u.id = t.user_id
     LEFT JOIN investments i ON i.id = t.investment_id
     ORDER BY t.id DESC`,
    [],
    (err, rows) => {
      if (err) {
        console.error('Admin trades error:', err.message);

        return res.status(500).json({
          success: false,
          message: 'Could not load trade records.'
        });
      }

      res.json({
        success: true,
        trades: rows
      });
    }
  );
});

// --------------------------------------------------
// ADMIN: CREATE TRADE
// --------------------------------------------------

router.post('/admin/trades', authenticate, adminOnly, (req, res) => {
  const userId = Number(req.body.user_id);
  const investmentId = req.body.investment_id
    ? Number(req.body.investment_id)
    : null;

  const symbol = String(req.body.symbol || '').trim().toUpperCase();
  const side = String(req.body.side || '').toLowerCase();
  const quantity = amountValue(req.body.quantity);
  const entryPrice = amountValue(req.body.entry_price);

  const fees = req.body.fees === undefined
    ? 0
    : nonNegative(req.body.fees);

  const note = String(req.body.admin_note || '').trim();

  if (
    !Number.isInteger(userId) ||
    userId < 1 ||
    !symbol ||
    symbol.length > 30 ||
    !['buy', 'sell'].includes(side) ||
    !quantity ||
    !entryPrice ||
    fees === null ||
    note.length > 1000
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter valid customer, symbol, side, quantity and entry price.'
    });
  }

  db.get(
    `SELECT id FROM users
     WHERE id = ? AND role = 'customer'`,
    [userId],
    (userError, user) => {
      if (userError || !user) {
        return res.status(404).json({
          success: false,
          message: 'Customer account not found.'
        });
      }

      const createTrade = () => {
        db.run(
          `INSERT INTO trades
           (
             user_id, investment_id, symbol, side,
             quantity, entry_price, fees, status,
             admin_note, created_by
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
          [
            userId,
            investmentId,
            symbol,
            side,
            quantity,
            entryPrice,
            fees,
            note,
            req.user.id
          ],
          function(insertError) {
            if (insertError) {
              console.error('Create trade error:', insertError.message);

              return res.status(500).json({
                success: false,
                message: 'Could not create trade record.'
              });
            }

            audit(
              req.user.id,
              'TRADE_CREATED',
              'Trade #' + this.lastID + ' for customer #' + userId
            );

            res.status(201).json({
              success: true,
              message: 'Trade record created.',
              tradeId: this.lastID
            });
          }
        );
      };

      if (investmentId !== null) {
        if (!Number.isInteger(investmentId) || investmentId < 1) {
          return res.status(400).json({
            success: false,
            message: 'Invalid investment record.'
          });
        }

        db.get(
          `SELECT id FROM investments
           WHERE id = ? AND user_id = ?`,
          [investmentId, userId],
          (investmentError, investment) => {
            if (investmentError || !investment) {
              return res.status(404).json({
                success: false,
                message: 'Investment record does not belong to this customer.'
              });
            }

            createTrade();
          }
        );
      } else {
        createTrade();
      }
    }
  );
});

// --------------------------------------------------
// ADMIN: UPDATE OR CLOSE TRADE
// --------------------------------------------------

router.patch('/admin/trades/:id', authenticate, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body.status || '').toLowerCase();
  const exitPrice = nonNegative(req.body.exit_price);

  const fees = req.body.fees === undefined
    ? null
    : nonNegative(req.body.fees);

  const note = String(req.body.admin_note || '').trim();

  if (
    !Number.isInteger(id) ||
    id < 1 ||
    !['open', 'closed', 'cancelled'].includes(status) ||
    note.length > 1000 ||
    (req.body.exit_price !== undefined && exitPrice === null) ||
    (req.body.fees !== undefined && fees === null)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter valid trade update details.'
    });
  }

  db.get(
    'SELECT * FROM trades WHERE id = ?',
    [id],
    (err, trade) => {
      if (err || !trade) {
        return res.status(404).json({
          success: false,
          message: 'Trade record not found.'
        });
      }

      if (trade.status !== 'open') {
        return res.status(409).json({
          success: false,
          message: 'Only open trades can be updated or closed.'
        });
      }

      if (status === 'closed' && exitPrice === null) {
        return res.status(400).json({
          success: false,
          message: 'An exit price is required to close a trade.'
        });
      }

      const finalFees = fees === null
        ? Number(trade.fees || 0)
        : fees;

      let profitLoss = null;

      if (status === 'closed') {
        const difference = trade.side === 'buy'
          ? exitPrice - Number(trade.entry_price)
          : Number(trade.entry_price) - exitPrice;

        profitLoss =
          (difference * Number(trade.quantity)) - finalFees;
      }

      db.run(
        `UPDATE trades
         SET status = ?,
             exit_price = ?,
             fees = ?,
             profit_loss = ?,
             admin_note = ?,
             closed_at = CASE
               WHEN ? = 'closed'
               THEN CURRENT_TIMESTAMP
               ELSE closed_at
             END,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND status = 'open'`,
        [
          status,
          status === 'closed' ? exitPrice : null,
          finalFees,
          profitLoss,
          note,
          status,
          id
        ],
        function(updateError) {
          if (updateError) {
            console.error('Update trade error:', updateError.message);

            return res.status(500).json({
              success: false,
              message: 'Could not update trade.'
            });
          }

          if (!this.changes) {
            return res.status(409).json({
              success: false,
              message: 'Trade was already updated.'
            });
          }

          audit(req.user.id, 'TRADE_' + status.toUpperCase(), 'Trade #' + id);

          res.json({
            success: true,
            message: status === 'closed'
              ? 'Trade closed and recorded.'
              : 'Trade updated.',
            profitLoss
          });
        }
      );
    }
  );
});

// --------------------------------------------------
// ADMIN: CREDIT CUSTOMER WALLET
// --------------------------------------------------

router.post('/admin/users/:id/credit', authenticate, adminOnly, (req, res) => {
  const userId = Number(req.params.id);
  const amount = amountValue(req.body.amount);
  const asset = assetValue(req.body.asset);
  const reason = String(req.body.reason || '').trim();
  const reference = String(req.body.reference || '').trim();

  if (
    !Number.isInteger(userId) ||
    userId < 1 ||
    !amount ||
    !asset ||
    !reason ||
    reason.length > 500 ||
    !reference ||
    reference.length > 100
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter a valid amount, asset, reason and unique reference.'
    });
  }

  db.get(
    `SELECT id FROM users
     WHERE id = ? AND role = 'customer'`,
    [userId],
    (userError, user) => {
      if (userError || !user) {
        return res.status(404).json({
          success: false,
          message: 'Customer account not found.'
        });
      }

      db.serialize(() => {
        db.run('BEGIN IMMEDIATE', (beginError) => {
          if (beginError) {
            return res.status(500).json({
              success: false,
              message: 'Could not begin wallet adjustment.'
            });
          }

          db.run(
            `INSERT INTO wallet_admin_adjustments
             (user_id, admin_id, asset, amount, reason, reference)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [userId, req.user.id, asset, amount, reason, reference],
            (adjustmentError) => {
              if (adjustmentError) {
                return rollback(
                  res,
                  String(adjustmentError.message || '').toLowerCase().includes('unique')
                    ? 409
                    : 500,
                  String(adjustmentError.message || '').toLowerCase().includes('unique')
                    ? 'This wallet credit reference has already been used.'
                    : 'Could not record wallet adjustment.'
                );
              }

              db.run(
                `INSERT OR IGNORE INTO wallet_balances
                 (user_id, asset, balance)
                 VALUES (?, ?, 0)`,
                [userId, asset],
                (walletError) => {
                  if (walletError) {
                    return rollback(res, 500, 'Could not create customer wallet.');
                  }

                  db.run(
                    `UPDATE wallet_balances
                     SET balance = balance + ?
                     WHERE user_id = ? AND asset = ?`,
                    [amount, userId, asset],
                    function(balanceError) {
                      if (balanceError || !this.changes) {
                        return rollback(res, 500, 'Could not credit customer wallet.');
                      }

                      db.run(
                        `INSERT INTO wallet_transactions
                         (user_id, type, asset, amount, reference, status)
                         VALUES (?, ?, ?, ?, ?, 'completed')`,
                        [
                          userId,
                          'admin_credit',
                          asset,
                          amount,
                          'ADMIN-CREDIT-' + reference
                        ],
                        (transactionError) => {
                          if (transactionError) {
                            return rollback(
                              res,
                              500,
                              'Could not record wallet transaction.'
                            );
                          }

                          db.run('COMMIT', (commitError) => {
                            if (commitError) {
                              return rollback(
                                res,
                                500,
                                'Could not complete wallet credit.'
                              );
                            }

                            audit(
                              req.user.id,
                              'CUSTOMER_WALLET_CREDITED',
                              'Customer #' + userId +
                              ', ' + amount + ' ' + asset +
                              ', reference ' + reference
                            );

                            res.status(201).json({
                              success: true,
                              message: 'Customer wallet credited.',
                              reference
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
    }
  );
});

// --------------------------------------------------
// ADMIN: PORTFOLIO SUMMARY
// --------------------------------------------------

router.get('/admin/portfolio-summary', authenticate, adminOnly, (req, res) => {
  db.all(
    `SELECT
       asset,
       COUNT(*) AS investmentCount,
       COALESCE(
         SUM(
           CASE
             WHEN status IN ('active', 'completed')
             THEN amount
             ELSE 0
           END
         ), 0
       ) AS totalInvested,
       COALESCE(
         SUM(
           CASE
             WHEN status IN ('active', 'completed')
             THEN current_value
             ELSE 0
           END
         ), 0
       ) AS totalCurrentValue
     FROM investments
     GROUP BY asset
     ORDER BY asset`,
    [],
    (investmentError, investmentStats) => {
      if (investmentError) {
        console.error('Investment summary error:', investmentError.message);

        return res.status(500).json({
          success: false,
          message: 'Could not load investment summary.'
        });
      }

      db.get(
        `SELECT
           COUNT(*) AS tradeCount,
           SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS openTrades,
           SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS closedTrades,
           COALESCE(
             SUM(
               CASE
                 WHEN status = 'closed'
                 THEN profit_loss
                 ELSE 0
               END
             ), 0
           ) AS realisedProfitLoss
         FROM trades`,
        [],
        (tradeError, tradeStats) => {
          if (tradeError) {
            console.error('Trade summary error:', tradeError.message);

            return res.status(500).json({
              success: false,
              message: 'Could not load trade summary.'
            });
          }

          res.json({
            success: true,
            investments: investmentStats,
            trades: tradeStats
          });
        }
      );
    }
  );
});

module.exports = router;
