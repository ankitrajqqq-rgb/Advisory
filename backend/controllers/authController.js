import crypto from 'node:crypto';
import axios from 'axios';
import User from '../models/user.model.js';
import ExpertProfile from '../models/ExpertProfile.models.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { sendEmail } from '../utils/sendEmail.js';
import { verifyOtpSchema, resendOtpSchema } from '../validators/auth.validators.js';

// Never log OTPs or auth secrets in production, or when NODE_ENV is omitted/undefined
const isDevEnvironment = () => process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';

// 1. General Signup (User or Expert)
export const signup = async (req, res) => {
    try {
        const {
            name,
            email,
            password,
            phone,
            role = 'USER',
            headline,
            qualification,
            experienceYears,
            languages,
            expertise,
            bio,
            profession,
            category
        } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ success: false, message: "Name, email, and password are required" });
        }

        const normalizedEmail = email.toLowerCase().trim();
        let user = await User.findOne({ email: normalizedEmail });
        if (user) {
            return res.status(400).json({ success: false, message: "User already exists with this email" });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const otp = crypto.randomInt(100000, 1000000).toString();
        const otpExpires = new Date(Date.now() + 10 * 60 * 1000);
        const otpLastSent = new Date();

        // Security: Never allow public registration as ADMIN
        const safeRole = role === 'EXPERT' ? 'EXPERT' : 'USER';

        user = new User({
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            phone: phone ? String(phone).trim() : undefined,
            role: safeRole,
            otp,
            otpExpires,
            otpLastSent,
            otpAttempts: 0,
            isVerified: false,
            isEmailVerified: false,
            isActive: true
        });

        await user.save();

        // If registered as EXPERT, also create initial pending ExpertProfile
        if (user.role === 'EXPERT') {
            const parsedLanguages = Array.isArray(languages)
                ? languages
                : typeof languages === 'string'
                ? languages.split(',').map((s) => s.trim()).filter(Boolean)
                : ['English'];

            const parsedExpertise = Array.isArray(expertise)
                ? expertise
                : typeof expertise === 'string'
                ? expertise.split(',').map((s) => s.trim()).filter(Boolean)
                : category
                ? [category]
                : ['General Consulting'];

            const profile = new ExpertProfile({
                userId: user._id,
                headline: headline || profession || 'Advisory Expert',
                bio: bio || 'Professional advisor on Advisory platform.',
                expertise: parsedExpertise,
                qualification: qualification || 'Certified Professional',
                experienceYears: Number(experienceYears) || 1,
                languages: parsedLanguages,
                verificationStatus: 'PENDING',
                isVerified: false
            });

            await profile.save();
        }

        try {
            await sendEmail({
                email: user.email,
                subject: 'Email Verification OTP - Advisory',
                message: `Your OTP for email verification is: ${otp}. It will expire in 10 minutes.`
            });
        } catch (emailError) {
            console.error("Email send warning (non-fatal):", emailError.message);
        }

        if (isDevEnvironment()) {
            console.log(`[AUTH] Verification OTP for ${user.email}: ${otp}`);
        }

        return res.status(201).json({
            success: true,
            message: "User registered successfully. Please check your email for the verification OTP.",
            userId: user._id
        });

    } catch (error) {
        console.error("Signup Error:", error);
        return res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// 2. Dedicated Expert Registration
export const expertSignup = async (req, res) => {
    try {
        const {
            name,
            email,
            password,
            phone,
            headline,
            qualification,
            experienceYears,
            languages,
            expertise,
            bio
        } = req.body;

        if (!name || !email || !password || !headline || !qualification || experienceYears === undefined || !bio) {
            return res.status(400).json({
                success: false,
                message: "Please fill in all required fields (name, email, password, headline, qualification, experience, bio)."
            });
        }

        const normalizedEmail = email.toLowerCase().trim();
        let user = await User.findOne({ email: normalizedEmail });
        if (user) {
            return res.status(400).json({ success: false, message: "An account already exists with this email address" });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const otp = crypto.randomInt(100000, 1000000).toString();
        const otpExpires = new Date(Date.now() + 10 * 60 * 1000);
        const otpLastSent = new Date();

        user = new User({
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            phone: phone ? String(phone).trim() : undefined,
            role: 'EXPERT',
            otp,
            otpExpires,
            otpLastSent,
            otpAttempts: 0,
            isVerified: false,
            isEmailVerified: false,
            isActive: true
        });

        await user.save();

        const parsedLanguages = Array.isArray(languages)
            ? languages
            : typeof languages === 'string'
            ? languages.split(',').map((s) => s.trim()).filter(Boolean)
            : ['English'];

        const parsedExpertise = Array.isArray(expertise)
            ? expertise
            : typeof expertise === 'string'
            ? expertise.split(',').map((s) => s.trim()).filter(Boolean)
            : ['Consulting'];

        const expertProfile = new ExpertProfile({
            userId: user._id,
            headline: headline.trim(),
            bio: bio.trim(),
            expertise: parsedExpertise,
            qualification: qualification.trim(),
            experienceYears: Number(experienceYears) || 0,
            languages: parsedLanguages,
            verificationStatus: 'PENDING',
            isVerified: false
        });

        await expertProfile.save();

        try {
            await sendEmail({
                email: user.email,
                subject: 'Advisory Expert Registration - Verify Your Email',
                message: `Thank you for applying to become an expert on Advisory! Your OTP for email verification is: ${otp}. It will expire in 10 minutes. Once verified, your application will be reviewed by our team.`
            });
        } catch (emailError) {
            console.error("Email send warning (non-fatal):", emailError.message);
        }

        if (isDevEnvironment()) {
            console.log(`[AUTH] Expert OTP for ${user.email}: ${otp}`);
        }

        return res.status(201).json({
            success: true,
            message: "Expert registration submitted successfully. Please verify your email with the OTP sent.",
            userId: user._id
        });

    } catch (error) {
        console.error("Expert Signup Error:", error);
        return res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// 3. Verify OTP
export const verifyOtp = async (req, res) => {
    try {
        const { email, otp } = req.body;

        if (!email || !otp) {
            return res.status(400).json({ success: false, message: "Email and OTP are required" });
        }

        const safeOtp = typeof otp === 'number' ? String(otp) : (typeof otp === 'string' ? otp.trim() : otp);
        const validation = verifyOtpSchema.safeParse({ email, otp: safeOtp });
        if (!validation.success) {
            const firstError = (validation.error.issues || validation.error.errors || [])[0]?.message || "Invalid email or OTP format";
            return res.status(400).json({ success: false, message: firstError });
        }

        const normalizedEmail = validation.data.email;
        const normalizedOtp = validation.data.otp;

        const user = await User.findOne({ email: normalizedEmail });
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        if (user.isVerified || user.isEmailVerified) {
            return res.status(400).json({ success: false, message: "Email is already verified. Please log in." });
        }

        // 1. Check if user is already locked out or OTP was already invalidated
        if ((user.otpAttempts && user.otpAttempts >= 5) || !user.otp) {
            await User.updateOne(
                { _id: user._id },
                { $unset: { otp: 1, otpExpires: 1 } }
            );
            return res.status(429).json({
                success: false,
                message: "Too many failed attempts. This OTP has been invalidated. Please request a new OTP."
            });
        }

        // 2. Check expiration
        if (user.otpExpires && user.otpExpires < Date.now()) {
            return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
        }

        // 3. If OTP does not match, atomically increment attempts using MongoDB $inc
        if (user.otp !== normalizedOtp) {
            const updatedUser = await User.findOneAndUpdate(
                { _id: user._id },
                { $inc: { otpAttempts: 1 } },
                { new: true }
            );

            const currentAttempts = updatedUser ? updatedUser.otpAttempts : 5;

            if (currentAttempts >= 5) {
                // Invalidate the OTP atomically upon reaching 5 attempts
                await User.updateOne(
                    { _id: user._id },
                    { $unset: { otp: 1, otpExpires: 1 } }
                );
                return res.status(429).json({
                    success: false,
                    message: "Too many failed attempts. This OTP has been invalidated. Please request a new OTP."
                });
            }

            const remaining = Math.max(0, 5 - currentAttempts);
            return res.status(400).json({
                success: false,
                message: `Invalid or expired OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            });
        }

        // 4. If OTP matches, atomically verify user while ensuring attempts < 5 and not expired
        const verifiedUser = await User.findOneAndUpdate(
            {
                _id: user._id,
                otp: normalizedOtp,
                otpAttempts: { $lt: 5 },
                otpExpires: { $gt: new Date() }
            },
            {
                $set: {
                    isVerified: true,
                    isEmailVerified: true,
                    otpAttempts: 0
                },
                $unset: {
                    otp: 1,
                    otpExpires: 1,
                    otpLastSent: 1
                }
            },
            { new: true }
        );

        if (!verifiedUser) {
            return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
        }

        return res.status(200).json({
            success: true,
            message: "Email verified successfully! You can now log in.",
            role: verifiedUser.role
        });

    } catch (error) {
        console.error("Verify OTP Error:", error);
        return res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// 3b. Resend OTP with Rate Limiting
export const resendOtp = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({ success: false, message: "Email is required" });
        }

        const validation = resendOtpSchema.safeParse({ email });
        if (!validation.success) {
            const firstError = (validation.error.issues || validation.error.errors || [])[0]?.message || "Please provide a valid email";
            return res.status(400).json({ success: false, message: firstError });
        }

        const normalizedEmail = validation.data.email;
        const user = await User.findOne({ email: normalizedEmail });

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found with this email" });
        }

        if (user.isVerified || user.isEmailVerified) {
            return res.status(400).json({ success: false, message: "Email is already verified. Please log in." });
        }

        // Rate limit / cooldown: 60 seconds
        const COOLDOWN_MS = 60 * 1000;
        if (user.otpLastSent && (Date.now() - new Date(user.otpLastSent).getTime() < COOLDOWN_MS)) {
            const secondsLeft = Math.ceil((COOLDOWN_MS - (Date.now() - new Date(user.otpLastSent).getTime())) / 1000);
            return res.status(429).json({
                success: false,
                message: `Please wait ${secondsLeft} second${secondsLeft === 1 ? '' : 's'} before requesting a new OTP.`
            });
        }

        const otp = crypto.randomInt(100000, 1000000).toString();
        const otpExpires = new Date(Date.now() + 10 * 60 * 1000);

        user.otp = otp;
        user.otpExpires = otpExpires;
        user.otpLastSent = new Date();
        user.otpAttempts = 0;
        await user.save();

        try {
            await sendEmail({
                email: user.email,
                subject: 'New Email Verification OTP - Advisory',
                message: `Your new OTP for email verification is: ${otp}. It will expire in 10 minutes.`
            });
        } catch (emailError) {
            console.error("Email send warning (non-fatal):", emailError.message);
        }

        if (isDevEnvironment()) {
            console.log(`[AUTH] Resent OTP for ${user.email}: ${otp}`);
        }

        return res.status(200).json({
            success: true,
            message: "A new verification OTP has been sent. Please check your email."
        });

    } catch (error) {
        console.error("Resend OTP Error:", error);
        return res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// 4. Role-aware Login with Strict Verification
export const login = async (req, res) => {
    try {
        const { email, password, loginType } = req.body;

        if (!email || !password) {
            return res.status(400).json({ success: false, message: "Email and password are required" });
        }

        const normalizedEmail = email.toLowerCase().trim();
        const user = await User.findOne({ email: normalizedEmail });
        if (!user) {
            return res.status(400).json({ success: false, message: "Invalid credentials" });
        }

        const isUserVerified = user.isVerified || user.isEmailVerified;
        if (!isUserVerified) {
            return res.status(403).json({ success: false, message: "Please verify your email before logging in." });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ success: false, message: "Invalid credentials" });
        }

        if (user.isActive === false) {
            return res.status(403).json({ success: false, message: "Your account has been deactivated or suspended. Please contact support." });
        }

        // Role-based verification checks
        if (loginType === 'ADMIN') {
            // Strictly require ADMIN role
            if (user.role !== 'ADMIN') {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. Administrator privileges required."
                });
            }
        } else if (loginType === 'EXPERT') {
            // Reject non-experts trying to use Expert Login
            if (user.role !== 'EXPERT' && user.role !== 'ADMIN') {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. This account does not have expert privileges. Please use Client Login."
                });
            }

            // For EXPERT role, check profile and verification status
            if (user.role === 'EXPERT') {
                const expertProfile = await ExpertProfile.findOne({ userId: user._id });
                if (!expertProfile) {
                    return res.status(403).json({
                        success: false,
                        message: "Expert profile not found. Please complete your expert registration."
                    });
                }

                if (expertProfile.verificationStatus === 'REJECTED') {
                    return res.status(403).json({
                        success: false,
                        message: "Your expert application was not approved. Please contact support."
                    });
                }

                if (!expertProfile.isVerified || expertProfile.verificationStatus !== 'VERIFIED') {
                    return res.status(403).json({
                        success: false,
                        message: "Your expert application is currently pending admin approval. You will receive access once verified."
                    });
                }
            }
        } else if (loginType === 'USER') {
            // Reject experts trying to log in through standard client login
            if (user.role === 'EXPERT') {
                return res.status(403).json({
                    success: false,
                    message: "This account is registered as an expert. Please select 'Login as Expert' to log in."
                });
            }
        } else {
            // No loginType specified (e.g. backward compatibility / direct API call)
            if (user.role === 'EXPERT') {
                const expertProfile = await ExpertProfile.findOne({ userId: user._id });
                if (!expertProfile || !expertProfile.isVerified || expertProfile.verificationStatus !== 'VERIFIED') {
                    return res.status(403).json({
                        success: false,
                        message: "Your expert application is currently pending admin approval. You will receive access once verified."
                    });
                }
            }
        }

        const token = jwt.sign(
            { id: user._id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        return res.status(200).json({
            success: true,
            message: "Logged in successfully",
            token,
            role: user.role,
            userId: user._id,
            userName: user.name,
            email: user.email
        });

    } catch (error) {
        console.error("Login Error:", error);
        return res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// Short-lived in-memory store for single-use OAuth exchange codes (60s TTL)
const oauthCodeStore = new Map();

setInterval(() => {
    const now = Date.now();
    for (const [code, entry] of oauthCodeStore.entries()) {
        if (now > entry.expiresAt) {
            oauthCodeStore.delete(code);
        }
    }
}, 60 * 1000).unref();

// 5. Helpers for Google OAuth URL and Origin Resolution
const getFrontendUrl = (req) => {
    if (process.env.FRONTEND_URL) {
        return process.env.FRONTEND_URL.replace(/\/$/, '');
    }
    const referer = req.get('referer');
    if (referer) {
        try {
            const parsed = new URL(referer);
            return `${parsed.protocol}//${parsed.host}`;
        } catch {
            // ignore malformed referer
        }
    }
    return 'http://localhost:5173';
};

const getCallbackUrl = (req) => {
    if (process.env.GOOGLE_CALLBACK_URL) {
        return process.env.GOOGLE_CALLBACK_URL;
    }
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.get('host');
    return `${protocol}://${host}/auth/google/callback`;
};

// 6. Initiate Google OAuth 2.0 Authorization Code Flow
export const googleAuthRedirect = (req, res) => {
    const frontendUrl = getFrontendUrl(req);

    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
        console.error("Google OAuth Error: GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is missing");
        return res.redirect(
            `${frontendUrl}/login?error=${encodeURIComponent(
                "Google OAuth is not configured. Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env."
            )}`
        );
    }

    // Cryptographic state nonce for CSRF mitigation
    const stateNonce = crypto.randomBytes(24).toString('hex');
    const statePayload = Buffer.from(
        JSON.stringify({
            nonce: stateNonce,
            frontendUrl,
            timestamp: Date.now()
        })
    ).toString('base64url');

    // Store state in httpOnly, sameSite lax cookie
    res.cookie('oauth_state', stateNonce, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 10 * 60 * 1000 // 10 minutes
    });

    const callbackUrl = getCallbackUrl(req);
    const rootUrl = 'https://accounts.google.com/o/oauth2/v2/auth';
    const params = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: 'openid email profile',
        prompt: 'select_account',
        state: statePayload
    });

    return res.redirect(`${rootUrl}?${params.toString()}`);
};

// 7. Google OAuth 2.0 Callback Handling
export const googleAuthCallback = async (req, res) => {
    const defaultFrontendUrl = getFrontendUrl(req);
    let targetFrontendUrl = defaultFrontendUrl;

    try {
        const { code, state, error } = req.query;

        if (error) {
            console.warn("Google OAuth callback returned error:", error);
            return res.redirect(
                `${targetFrontendUrl}/login?error=${encodeURIComponent(
                    req.query.error_description || "Google authorization was cancelled or denied."
                )}`
            );
        }

        if (!code || !state) {
            return res.redirect(
                `${targetFrontendUrl}/login?error=${encodeURIComponent("Missing authorization code or state parameter.")}`
            );
        }

        // Validate state payload
        let statePayload;
        try {
            statePayload = JSON.parse(Buffer.from(state, 'base64url').toString('utf8'));
        } catch {
            return res.redirect(
                `${targetFrontendUrl}/login?error=${encodeURIComponent("Invalid OAuth state parameter format.")}`
            );
        }

        if (statePayload?.frontendUrl) {
            targetFrontendUrl = statePayload.frontendUrl;
        }

        const storedNonce = req.cookies?.oauth_state;
        res.clearCookie('oauth_state');

        if (!storedNonce || storedNonce !== statePayload.nonce) {
            return res.redirect(
                `${targetFrontendUrl}/login?error=${encodeURIComponent(
                    "OAuth state mismatch or expired session. Please try logging in again."
                )}`
            );
        }

        if (Date.now() - (statePayload.timestamp || 0) > 10 * 60 * 1000) {
            return res.redirect(
                `${targetFrontendUrl}/login?error=${encodeURIComponent(
                    "OAuth login session timed out. Please try again."
                )}`
            );
        }

        if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
            return res.redirect(
                `${targetFrontendUrl}/login?error=${encodeURIComponent(
                    "Google OAuth credentials are not configured on the backend server."
                )}`
            );
        }

        const callbackUrl = getCallbackUrl(req);

        // Exchange authorization code for tokens
        const tokenResponse = await axios.post(
            'https://oauth2.googleapis.com/token',
            new URLSearchParams({
                code,
                client_id: process.env.GOOGLE_CLIENT_ID,
                client_secret: process.env.GOOGLE_CLIENT_SECRET,
                redirect_uri: callbackUrl,
                grant_type: 'authorization_code'
            }).toString(),
            {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                timeout: 10000
            }
        );

        const { access_token } = tokenResponse.data;

        // Fetch user profile from Google
        const userInfoResponse = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${access_token}` },
            timeout: 10000
        });

        const googleUser = userInfoResponse.data;
        const email = googleUser.email?.toLowerCase()?.trim();

        if (!email) {
            return res.redirect(
                `${targetFrontendUrl}/login?error=${encodeURIComponent("Could not retrieve email address from Google profile.")}`
            );
        }

        let user = await User.findOne({ email });

        if (user) {
            if (user.status === 'SUSPENDED') {
                return res.redirect(
                    `${targetFrontendUrl}/login?error=${encodeURIComponent(
                        "Your account has been suspended. Please contact support."
                    )}`
                );
            }

            if (!user.isEmailVerified || !user.isVerified) {
                user.isEmailVerified = true;
                user.isVerified = true;
            }
            if (!user.avatar && googleUser.picture) {
                user.avatar = googleUser.picture;
            }
            if (!user.googleId && googleUser.sub) {
                user.googleId = googleUser.sub;
            }
            await user.save();
        } else {
            // New user registration via Google - strictly assign role: USER (never grant ADMIN privileges)
            const salt = await bcrypt.genSalt(10);
            const randomPassword = crypto.randomBytes(32).toString('hex');
            const hashedPassword = await bcrypt.hash(randomPassword, salt);

            user = new User({
                name: googleUser.name || email.split('@')[0],
                email,
                password: hashedPassword,
                role: 'USER',
                avatar: googleUser.picture || '',
                isEmailVerified: true,
                isVerified: true,
                status: 'ACTIVE',
                isActive: true,
                googleId: googleUser.sub
            });
            await user.save();
        }

        const token = jwt.sign(
            { id: user._id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        // Security: generate high-entropy, short-lived (60s), single-use code instead of exposing JWT in URL query
        const authCode = crypto.randomBytes(32).toString('hex');
        oauthCodeStore.set(authCode, {
            token,
            role: user.role,
            userId: user._id.toString(),
            userName: user.name,
            email: user.email,
            expiresAt: Date.now() + 60 * 1000
        });

        const targetUrl = new URL('/auth/callback', targetFrontendUrl);
        targetUrl.searchParams.set('code', authCode);

        return res.redirect(targetUrl.toString());

    } catch (error) {
        console.error("Google OAuth Callback Error:", error.response?.data || error.message);
        return res.redirect(
            `${targetFrontendUrl}/login?error=${encodeURIComponent("Failed to authenticate with Google. Please try again.")}`
        );
    }
};

// 8. Direct Token Verification Endpoint (POST /auth/google)
export const googleTokenAuth = async (req, res) => {
    try {
        const { credential } = req.body;
        if (!credential) {
            return res.status(400).json({
                success: false,
                message: "Google credential ID token is required."
            });
        }

        let googleUser;
        try {
            const response = await axios.get(
                `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
                { timeout: 10000 }
            );
            googleUser = response.data;
        } catch (err) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired Google token."
            });
        }

        if (process.env.GOOGLE_CLIENT_ID && googleUser.aud !== process.env.GOOGLE_CLIENT_ID) {
            return res.status(401).json({
                success: false,
                message: "Token audience does not match configured Google Client ID."
            });
        }

        if (!['accounts.google.com', 'https://accounts.google.com'].includes(googleUser.iss)) {
            return res.status(401).json({
                success: false,
                message: "Invalid token issuer."
            });
        }

        const email = googleUser.email?.toLowerCase()?.trim();
        if (!email) {
            return res.status(400).json({
                success: false,
                message: "Unable to retrieve email from Google profile."
            });
        }

        let user = await User.findOne({ email });

        if (user) {
            if (user.status === 'SUSPENDED') {
                return res.status(403).json({
                    success: false,
                    message: "Your account has been suspended. Please contact support."
                });
            }

            if (!user.isEmailVerified || !user.isVerified) {
                user.isEmailVerified = true;
                user.isVerified = true;
            }
            if (!user.avatar && googleUser.picture) {
                user.avatar = googleUser.picture;
            }
            if (!user.googleId && googleUser.sub) {
                user.googleId = googleUser.sub;
            }
            await user.save();
        } else {
            // New user registration via Google - strictly assign role: USER
            const salt = await bcrypt.genSalt(10);
            const randomPassword = crypto.randomBytes(32).toString('hex');
            const hashedPassword = await bcrypt.hash(randomPassword, salt);

            user = new User({
                name: googleUser.name || email.split('@')[0],
                email,
                password: hashedPassword,
                role: 'USER',
                avatar: googleUser.picture || '',
                isEmailVerified: true,
                isVerified: true,
                status: 'ACTIVE',
                isActive: true,
                googleId: googleUser.sub
            });
            await user.save();
        }

        const token = jwt.sign(
            { id: user._id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        return res.status(200).json({
            success: true,
            message: "Google login successful",
            token,
            role: user.role,
            userId: user._id,
            userName: user.name,
            email: user.email
        });
    } catch (error) {
        console.error("Google Token Auth Error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error during Google authentication."
        });
    }
};

// 9. Exchange Short-Lived Authorization Code for JWT Session (POST /auth/google/exchange)
export const exchangeGoogleAuthCode = async (req, res) => {
    try {
        const { code } = req.body;
        if (!code || typeof code !== 'string') {
            return res.status(400).json({
                success: false,
                message: "Valid authorization code is required."
            });
        }

        const authData = oauthCodeStore.get(code);
        if (!authData) {
            return res.status(400).json({
                success: false,
                message: "Invalid or already consumed authorization code."
            });
        }

        // Single-use: delete immediately upon retrieval
        oauthCodeStore.delete(code);

        if (Date.now() > authData.expiresAt) {
            return res.status(400).json({
                success: false,
                message: "Authorization code has expired. Please log in again."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Code exchanged successfully",
            token: authData.token,
            role: authData.role,
            userId: authData.userId,
            userName: authData.userName,
            email: authData.email
        });
    } catch (error) {
        console.error("Exchange Google Auth Code Error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error during authorization code exchange."
        });
    }
};

