const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('./database');
const { authenticate, adminOnly } = require('./middleware');
const router = express.Router();
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
db.run(`
  CREATE TABLE IF NOT EXISTS news (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    image_url TEXT,
    published INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + crypto.randomBytes(8).toString('hex') + path.extname(file.originalname).toLowerCase());
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WEBP and GIF images are allowed.'));
    }
    cb(null, true);
  }
});
function removeImage(imageUrl) {
  if (!imageUrl) return;
  fs.unlink(path.join(uploadDir, path.basename(imageUrl)), () => {});
}
router.get('/news', authenticate, (req, res) => {
  db.all(
    'SELECT id, title, content, image_url, created_at FROM news WHERE published = 1 ORDER BY id DESC',
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ success: false, message: 'Could not load news.' });
      res.json({ success: true, news: rows || [] });
    }
  );
});
router.get('/admin/news', authenticate, adminOnly, (req, res) => {
  db.all('SELECT * FROM news ORDER BY id DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ success: false, message: 'Could not load news.' });
    res.json({ success: true, news: rows || [] });
  });
});
router.post('/admin/news', authenticate, adminOnly, (req, res) => {
  upload.single('image')(req, res, err => {
    if (err) return res.status(400).json({ success: false, message: err.message });
    const title = String(req.body.title || '').trim();
    const content = String(req.body.content || '').trim();
    if (!title || !content) {
      if (req.file) removeImage('/uploads/' + req.file.filename);
      return res.status(400).json({ success: false, message: 'Enter a headline and news content.' });
    }
    const imageUrl = req.file ? '/uploads/' + req.file.filename : null;
    db.run(
      'INSERT INTO news (title, content, image_url) VALUES (?, ?, ?)',
      [title, content, imageUrl],
      function (err) {
        if (err) {
          removeImage(imageUrl);
          return res.status(500).json({ success: false, message: 'Could not save news.' });
        }
        res.status(201).json({ success: true, message: 'News created. Publish it when ready.', id: this.lastID });
      }
    );
  });
});
router.patch('/admin/news/:id/publish', authenticate, adminOnly, (req, res) => {
  const published = req.body.published ? 1 : 0;
  db.run(
    'UPDATE news SET published = ? WHERE id = ?',
    [published, Number(req.params.id)],
    function (err) {
      if (err) return res.status(500).json({ success: false, message: 'Could not update news.' });
      if (!this.changes) return res.status(404).json({ success: false, message: 'News item not found.' });
      res.json({ success: true, message: published ? 'News published.' : 'News unpublished.' });
    }
  );
});
router.delete('/admin/news/:id', authenticate, adminOnly, (req, res) => {
  db.get('SELECT image_url FROM news WHERE id = ?', [Number(req.params.id)], (err, row) => {
    if (err) return res.status(500).json({ success: false, message: 'Could not find news.' });
    if (!row) return res.status(404).json({ success: false, message: 'News item not found.' });
    db.run('DELETE FROM news WHERE id = ?', [Number(req.params.id)], function (deleteError) {
      if (deleteError) return res.status(500).json({ success: false, message: 'Could not delete news.' });
      removeImage(row.image_url);
      res.json({ success: true, message: 'News deleted.' });
    });
  });
});
module.exports = router;
