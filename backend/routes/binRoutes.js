const express = require('express');
const router = express.Router();
const binController = require('../controllers/binController');
const { requireAuth, requireAdmin } = require('../middleware/authMiddleware');

router.get('/', requireAuth, binController.listBins);
router.post('/', requireAuth, requireAdmin, binController.createBin);
router.put('/:id', requireAuth, requireAdmin, binController.updateBin);
router.delete('/:id', requireAuth, requireAdmin, binController.deleteBin);

module.exports = router;
