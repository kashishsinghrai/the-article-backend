import express from 'express';
import * as authController from '../controllers/authController';
import { authenticate } from '../middlewares/auth';

const router = express.Router();

router.post('/register', authController.register);
router.post('/login', authController.login);

// Check if authenticate middleware is correctly passing req.user
router.get('/me', authenticate, authController.getMe);
router.put('/update-password', authenticate, authController.updatePassword);

export default router;