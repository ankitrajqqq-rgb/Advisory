import express from 'express';
import { getExpertDashboard } from '../controllers/expertDashboardController.js';
import { verifyToken, verifyExpert } from '../middlewares/authMiddlewares.js';

const router = express.Router();

router.get('/', verifyToken, verifyExpert, getExpertDashboard);

export default router;
