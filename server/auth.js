
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./database');
const { sendWelcomeEmail } = require('./email');

const router = express.Router();

function tokenFor(user) {
  return jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
}

function log(actorId, action, details) {
  db.run(
    'INSERT INTO audit_logs (actor_id, action, details) VALUES (?, ?, ?)',
    [actorId, action, details || '']
  );
}

function publicUser(row) {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    username: row.username,
    email: row.email,
    role: row.role,
    status: row.status,
    createdAt: row.created_at
  };
}

// CUSTOMER REGISTRATION
router.post('/register', async (req, res) => {
  try {
    const { firstName, lastName, email, password } = req.body || {};

    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Complete all required fields.'
      });
    }

    if (String(password).length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters.'
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const cleanFirstName = String(firstName).trim();
    const cleanLastName = String(lastName).trim();

    const hash = await bcrypt.hash(String(password), 12);

    db.run(
      `INSERT INTO users
       (first_name, last_name, email, password, role)
       VALUES (?, ?, ?, ?, ?)`,
      [
        cleanFirstName,
        cleanLastName,
        normalizedEmail,
        hash,
        'customer'
      ],
      function (err) {
        if (err) {
          return res.status(409).json({
            success: false,
            message: 'An account with this email already exists.'
          });
        }

        const user = {
          id: this.lastID,
          role: 'customer'
        };

        log(user.id, 'CUSTOMER_REGISTERED', normalizedEmail);

        // Email is sent separately. A delivery failure must not
        // prevent the customer from registering successfully.
        sendWelcomeEmail({
          firstName: cleanFirstName,
          lastName: cleanLastName,
          email: normalizedEmail
        }).catch(error => {
          console.error('Welcome email could not be sent:', error.message);
        });

        return res.status(201).json({
          success: true,
          message: 'Account created successfully.',
          token: tokenFor(user),
          user: {
            id: user.id,
            firstName: cleanFirstName,
            lastName: cleanLastName,
            email: normalizedEmail,
            role: 'customer',
            status: 'active'
          }
        });
      }
    );
  } catch (error) {
    console.error('Registration error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Registration could not be completed.'
    });
  }
});

// LOGIN
router.post('/login', (req, res) => {
  const { identifier, email, password } = req.body || {};

  const loginId = String(identifier || email || '').trim();

  if (!loginId || !password) {
    return res.status(400).json({
      success: false,
      message: 'Enter your username/email and password.'
    });
  }

  const sql = `
    SELECT *
    FROM users
    WHERE username = ? COLLATE NOCASE
       OR email = ? COLLATE NOCASE
    ORDER BY
      CASE
        WHEN username = ? COLLATE NOCASE THEN 0
        ELSE 1
      END,
      id ASC
    LIMIT 1
  `;

  db.get(sql, [loginId, loginId, loginId], async (err, row) => {
    try {
      if (err) {
        console.error('Login database error:', err.message);

        return res.status(500).json({
          success: false,
          message: 'Unable to complete login.'
        });
      }

      if (!row) {
        return res.status(401).json({
          success: false,
          message: 'Invalid sign-in details.'
        });
      }

      if (row.status !== 'active') {
        return res.status(403).json({
          success: false,
          message: 'This account is currently unavailable. Contact support.'
        });
      }

      const valid = await bcrypt.compare(
        String(password),
        row.password
      );

      if (!valid) {
        return res.status(401).json({
          success: false,
          message: 'Invalid sign-in details.'
        });
      }

      log(row.id, 'LOGIN_SUCCESS', row.email);

      const user = publicUser(row);
      const token = tokenFor(row);

      console.log(
        'Successful login:',
        row.username || row.email,
        '| Role:',
        row.role
      );

      return res.json({
        success: true,
        message: 'Sign-in successful.',
        token,
        user
      });
    } catch (error) {
      console.error('Login error:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Login could not be completed.'
      });
    }
  });
});

module.exports = router;
