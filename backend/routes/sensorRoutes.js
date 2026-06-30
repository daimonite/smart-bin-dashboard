const express = require('express');
const router = express.Router();
const sensorController = require('../controllers/sensorController');
const { requireAuth, requireDeviceKey } = require('../middleware/authMiddleware');

// Called by the LoRa gateway ESP32 (device key, not user login)
router.post('/data', requireDeviceKey, sensorController.receiveReading);

// Called by the dashboard (logged-in user)
router.get('/bins/latest', requireAuth, sensorController.getLatestPerBin);
router.get('/bins/:id/history', requireAuth, sensorController.getBinHistory);
router.get('/alerts', requireAuth, sensorController.getAlerts);
router.patch('/alerts/:id/resolve', requireAuth, sensorController.resolveAlert);

module.exports = router;
