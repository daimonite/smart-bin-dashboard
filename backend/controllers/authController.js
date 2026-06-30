const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
require('dotenv').config();

// POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    res.json({
      token,
      user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error during login.' });
  }
};

// POST /api/auth/users  (admin only - create operator/admin accounts)
exports.createUser = async (req, res) => {
  try {
    const { full_name, username, password, role } = req.body;
    if (!full_name || !username || !password) {
      return res.status(400).json({ error: 'full_name, username and password are required.' });
    }
    const password_hash = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO users (full_name, username, password_hash, role) VALUES (?, ?, ?, ?)',
      [full_name, username, password_hash, role === 'admin' ? 'admin' : 'operator']
    );
    res.status(201).json({ message: 'User created.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Username already exists.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Server error creating user.' });
  }
};

// GET /api/auth/users (admin only)
exports.listUsers = async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id, full_name, username, role, created_at FROM users ORDER BY id'
  );
  res.json(rows);
};

// DELETE /api/auth/users/:id (admin only)
exports.deleteUser = async (req, res) => {
  await pool.query('DELETE FROM users WHERE id = ?', [req.params.id]);
  res.json({ message: 'User deleted.' });
};
