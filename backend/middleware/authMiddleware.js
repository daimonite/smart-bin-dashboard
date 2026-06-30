const jwt = require('jsonwebtoken');
require('dotenv').config();

// Protects dashboard routes - requires a valid JWT from a logged-in user
function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Not authenticated. Please log in.' });
  }
  const token = header.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { id, username, role }
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

// Only allows admins through (used for managing bins/users)
function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admins only.' });
  }
  next();
}

// Protects the endpoint the ESP32/LoRa gateway posts sensor data to.
// The device sends a shared secret key instead of a user JWT.
function requireDeviceKey(req, res, next) {
  const key = req.headers['x-api-key'];
  if (!key || key !== process.env.DEVICE_API_KEY) {
    return res.status(401).json({ error: 'Invalid or missing device API key.' });
  }
  next();
}

module.exports = { requireAuth, requireAdmin, requireDeviceKey };
