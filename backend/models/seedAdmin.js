// Run once to create your first login: node models/seedAdmin.js
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

async function seed() {
  const full_name = 'System Administrator';
  const username = 'admin';
  const password = 'admin123'; // ⚠️ change this immediately after first login
  const role = 'admin';

  const password_hash = await bcrypt.hash(password, 10);

  try {
    await pool.query(
      `INSERT INTO users (full_name, username, password_hash, role) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
      [full_name, username, password_hash, role]
    );
    console.log('✅ Admin user ready:');
    console.log('   username:', username);
    console.log('   password:', password);
    console.log('⚠️  Log in and create a new admin account with a strong password, then delete this one.');
  } catch (err) {
    console.error('❌ Failed to seed admin:', err.message);
  } finally {
    process.exit();
  }
}

seed();
