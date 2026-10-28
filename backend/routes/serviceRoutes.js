import express from 'express';
import {
  createService,
  getServices,
  getServiceById,
  getMyServices,
  updateService,
  deleteService
} from '../controllers/serviceController.js';
import { verifyToken, verifyExpert } from '../middlewares/authMiddlewares.js';

const router = express.Router();

router.post('/', verifyToken, verifyExpert, createService);
router.get('/', getServices);
router.get('/my-services', verifyToken, verifyExpert, getMyServices); // must be declared before '/:id'
router.get('/:id', getServiceById);
router.put('/:id', verifyToken, verifyExpert, updateService);
router.delete('/:id', verifyToken, verifyExpert, deleteService);

export default router;
