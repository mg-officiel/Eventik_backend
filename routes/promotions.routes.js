import express from 'express';
const router = express.Router();

// Tes routes ici
router.get('/', (req, res) => {
  res.json({ message: 'Promotions OK' });
});

export { router as promotionsRoutes };