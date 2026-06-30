const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { requireAuth, requireAdmin } = require('../middleware/authMiddleware');

router.post('/login', authController.login);

// User management - admin only
router.get('/users', requireAuth, requireAdmin, authController.listUsers);
router.post('/users', requireAuth, requireAdmin, authController.createUser);
router.delete('/users/:id', requireAuth, requireAdmin, authController.deleteUser);

module.exports = router;
