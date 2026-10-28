import express from 'express';
import {
    signup,
    expertSignup,
    verifyOtp,
    resendOtp,
    login,
    googleAuthRedirect,
    googleAuthCallback,
    googleTokenAuth,
    exchangeGoogleAuthCode
} from '../controllers/authController.js';
import { loginLimiter, verifyOtpLimiter, resendOtpLimiter } from '../middlewares/rateLimiter.js';

const router = express.Router();

router.post('/signup', signup);
router.post('/expert-register', expertSignup);
router.post('/verify-otp', verifyOtpLimiter, verifyOtp);
router.post('/resend-otp', resendOtpLimiter, resendOtp);
router.post('/login', loginLimiter, login);

// Google OAuth routes
router.get('/google', loginLimiter, googleAuthRedirect);
router.get('/google/callback', googleAuthCallback);
router.post('/google', loginLimiter, googleTokenAuth);
router.post('/google/exchange', loginLimiter, exchangeGoogleAuthCode);

export default router;
