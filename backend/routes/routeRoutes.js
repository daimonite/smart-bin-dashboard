const express = require('express');
const router = express.Router();
const binController = require('../controllers/binController');
const { requireAuth } = require('../middleware/authMiddleware');

router.get('/recommendation', requireAuth, binController.getRouteRecommendation);

module.exports = router;
