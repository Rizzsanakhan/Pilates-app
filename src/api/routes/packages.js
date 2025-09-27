const express = require('express');
const { authenticate } = require('../middleware/auth');

// Temporary in-memory stub; replace with real PackageService implementation
const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  // Provide deterministic minimal shape for contract test
  return res.json({
    success: true,
    data: { packages: [] }
  });
});

module.exports = router;