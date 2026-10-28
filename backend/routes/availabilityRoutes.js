import express from 'express';
import { setAvailability, getExpertAvailability, getMyAvailability } from '../controllers/availabilityController.js';
import { verifyToken, verifyExpert } from '../middlewares/authMiddlewares.js';

const router = express.Router();

router.post('/set', verifyToken, verifyExpert, setAvailability); 
router.get('/my', verifyToken, verifyExpert, getMyAvailability);
router.get('/:expertId', getExpertAvailability);  

export default router;
