const jwt = require('jsonwebtoken');
const db = require('./database');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ success:false, message:'Please sign in.' });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    db.get('SELECT id,first_name,last_name,username,email,role,status,created_at FROM users WHERE id=?', [decoded.id], (err, user) => {
      if (err || !user || user.status !== 'active') return res.status(401).json({ success:false, message:'Your session is no longer valid.' });
      req.user = user;
      next();
    });
  } catch (e) { return res.status(401).json({ success:false, message:'Your session has expired. Please sign in again.' }); }
}
function adminOnly(req, res, next) {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ success:false, message:'Administrator access required.' });
  next();
}
module.exports = { authenticate, adminOnly };
