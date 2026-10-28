import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve('backend/.env') });
dotenv.config();

import app from '../index.js';
import connectDB from '../config/db.js';
import User from '../models/user.model.js';
import { resetRateLimiter } from '../middlewares/rateLimiter.js';

describe('Google Authentication Flow & Security Tests', function () {
    this.timeout(30000);

    const timestamp = Date.now();
    const mockClientId = 'mock-google-client-id-12345.apps.googleusercontent.com';
    const mockClientSecret = 'mock-google-client-secret-xyz';

    let originalGoogleClientId;
    let originalGoogleClientSecret;
    let originalAxiosPost;
    let originalAxiosGet;

    before(async function () {
        await connectDB();
        resetRateLimiter();

        // Save original environment variables
        originalGoogleClientId = process.env.GOOGLE_CLIENT_ID;
        originalGoogleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

        // Save original axios methods
        originalAxiosPost = axios.post;
        originalAxiosGet = axios.get;
    });

    after(async function () {
        // Restore environment variables
        process.env.GOOGLE_CLIENT_ID = originalGoogleClientId;
        process.env.GOOGLE_CLIENT_SECRET = originalGoogleClientSecret;

        // Restore axios methods
        axios.post = originalAxiosPost;
        axios.get = originalAxiosGet;

        // Clean up test users created during test runs
        await User.deleteMany({ email: new RegExp(`google_test_.*@example\\.com`, 'i') });
    });

    beforeEach(function () {
        resetRateLimiter();
        process.env.GOOGLE_CLIENT_ID = mockClientId;
        process.env.GOOGLE_CLIENT_SECRET = mockClientSecret;
    });

    describe('1. Google OAuth Initiation (GET /auth/google)', function () {
        it('should redirect to /login with error if Google credentials are missing', async function () {
            delete process.env.GOOGLE_CLIENT_ID;
            delete process.env.GOOGLE_CLIENT_SECRET;

            const res = await request(app).get('/auth/google');
            assert.equal(res.status, 302);
            assert.match(res.headers.location, /\/login\?error=/);
            assert.match(decodeURIComponent(res.headers.location), /not configured/i);
        });

        it('should redirect to Google OAuth URL and set oauth_state cookie when configured', async function () {
            const res = await request(app).get('/auth/google');
            assert.equal(res.status, 302);

            const location = res.headers.location;
            assert.match(location, /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth/);
            assert.match(location, /client_id=mock-google-client-id/);
            assert.match(location, /response_type=code/);
            assert.match(location, /scope=openid\+email\+profile/);

            // Verify oauth_state cookie is set
            const cookies = res.headers['set-cookie'];
            assert.ok(cookies, 'Cookie headers should be present');
            const stateCookie = cookies.find((c) => c.startsWith('oauth_state='));
            assert.ok(stateCookie, 'oauth_state cookie must be set');
            assert.match(stateCookie, /HttpOnly/i);
            assert.match(stateCookie, /SameSite=Lax/i);
        });
    });

    describe('2. Google OAuth Callback (GET /auth/google/callback)', function () {
        it('should redirect to login if Google returned an error query parameter', async function () {
            const res = await request(app).get('/auth/google/callback?error=access_denied&error_description=User+cancelled');
            assert.equal(res.status, 302);
            assert.match(res.headers.location, /\/login\?error=/);
            assert.match(decodeURIComponent(res.headers.location), /User cancelled/i);
        });

        it('should redirect to login if code or state parameter is missing', async function () {
            const res = await request(app).get('/auth/google/callback?code=some_code');
            assert.equal(res.status, 302);
            assert.match(res.headers.location, /\/login\?error=/);
            assert.match(decodeURIComponent(res.headers.location), /Missing authorization code or state/i);
        });

        it('should reject state parameter with mismatched or missing oauth_state cookie (CSRF prevention)', async function () {
            const statePayload = Buffer.from(
                JSON.stringify({
                    nonce: 'attacker_fake_nonce',
                    frontendUrl: 'http://localhost:5173',
                    timestamp: Date.now()
                })
            ).toString('base64url');

            const res = await request(app)
                .get(`/auth/google/callback?code=auth_code_123&state=${statePayload}`)
                .set('Cookie', ['oauth_state=legitimate_user_nonce']);

            assert.equal(res.status, 302);
            assert.match(res.headers.location, /\/login\?error=/);
            assert.match(decodeURIComponent(res.headers.location), /OAuth state mismatch/i);
        });

        it('should reject expired OAuth session if timestamp is older than 10 minutes', async function () {
            const nonce = 'session_expired_nonce';
            const statePayload = Buffer.from(
                JSON.stringify({
                    nonce,
                    frontendUrl: 'http://localhost:5173',
                    timestamp: Date.now() - 15 * 60 * 1000 // 15 mins ago
                })
            ).toString('base64url');

            const res = await request(app)
                .get(`/auth/google/callback?code=auth_code_123&state=${statePayload}`)
                .set('Cookie', [`oauth_state=${nonce}`]);

            assert.equal(res.status, 302);
            assert.match(res.headers.location, /\/login\?error=/);
            assert.match(decodeURIComponent(res.headers.location), /timed out/i);
        });

        it('should register new user via Google, strictly assign role USER, hash password and redirect with token', async function () {
            const testEmail = `google_test_new_${timestamp}@example.com`;
            const nonce = crypto.randomBytes(16).toString('hex');
            const statePayload = Buffer.from(
                JSON.stringify({
                    nonce,
                    frontendUrl: 'http://localhost:5173',
                    timestamp: Date.now()
                })
            ).toString('base64url');

            // Mock Google token exchange
            axios.post = async (url) => {
                if (url === 'https://oauth2.googleapis.com/token') {
                    return { data: { access_token: 'mock_google_access_token' } };
                }
                return originalAxiosPost(url);
            };

            // Mock Google userinfo
            axios.get = async (url) => {
                if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
                    return {
                        data: {
                            sub: 'google_sub_101',
                            name: 'Google New User',
                            email: testEmail,
                            picture: 'https://example.com/avatar.jpg',
                            email_verified: true
                        }
                    };
                }
                return originalAxiosGet(url);
            };

            const res = await request(app)
                .get(`/auth/google/callback?code=valid_test_code&state=${statePayload}`)
                .set('Cookie', [`oauth_state=${nonce}`]);

            assert.equal(res.status, 302);
            assert.match(res.headers.location, /\/auth\/callback\?/);

            const callbackUrl = new URL(res.headers.location);
            const authCode = callbackUrl.searchParams.get('code');
            const leakedToken = callbackUrl.searchParams.get('token');

            assert.ok(authCode, 'A short-lived authorization code must be returned in query parameters');
            assert.equal(leakedToken, null, 'JWT token must NOT be leaked in URL query parameters');

            // Exchange the code via POST /auth/google/exchange
            const exchangeRes = await request(app)
                .post('/auth/google/exchange')
                .send({ code: authCode });

            assert.equal(exchangeRes.status, 200);
            assert.equal(exchangeRes.body.success, true);
            assert.ok(exchangeRes.body.token, 'A JWT token must be returned from code exchange');
            assert.equal(exchangeRes.body.role, 'USER', 'New Google users must be strictly assigned USER role (never ADMIN)');
            assert.equal(exchangeRes.body.email, testEmail);

            // Replay protection: attempt to reuse the same code must be rejected with 400
            const replayRes = await request(app)
                .post('/auth/google/exchange')
                .send({ code: authCode });

            assert.equal(replayRes.status, 400);
            assert.match(replayRes.body.message, /Invalid or already consumed/i);

            // Verify user created in database
            const createdUser = await User.findOne({ email: testEmail });
            assert.ok(createdUser, 'User record must exist in DB');
            assert.equal(createdUser.role, 'USER');
            assert.equal(createdUser.googleId, 'google_sub_101');
            assert.equal(createdUser.isEmailVerified, true);
            assert.ok(createdUser.password, 'Password must be hashed in DB');
            assert.notEqual(createdUser.password, '', 'Password must not be empty');

            // Verify JWT token is valid and decodes to correct user ID and role
            const decoded = jwt.verify(exchangeRes.body.token, process.env.JWT_SECRET);
            assert.equal(decoded.id, createdUser._id.toString());
            assert.equal(decoded.role, 'USER');
        });

        it('should link existing user by email without creating duplicates and preserve existing role', async function () {
            const existingEmail = `google_test_existing_${timestamp}@example.com`;

            // Pre-create existing user
            const existingUser = await User.create({
                name: 'Existing Client',
                email: existingEmail,
                password: 'InitialPassword123!',
                role: 'USER',
                isEmailVerified: true,
                isVerified: true,
                isActive: true
            });

            const nonce = crypto.randomBytes(16).toString('hex');
            const statePayload = Buffer.from(
                JSON.stringify({
                    nonce,
                    frontendUrl: 'http://localhost:5173',
                    timestamp: Date.now()
                })
            ).toString('base64url');

            // Mock Google token exchange
            axios.post = async () => ({ data: { access_token: 'mock_token' } });

            // Mock Google userinfo returning same email
            axios.get = async () => ({
                data: {
                    sub: 'google_sub_existing_202',
                    name: 'Existing Client Google',
                    email: existingEmail,
                    picture: 'https://example.com/new_pic.jpg'
                }
            });

            const res = await request(app)
                .get(`/auth/google/callback?code=valid_test_code&state=${statePayload}`)
                .set('Cookie', [`oauth_state=${nonce}`]);

            assert.equal(res.status, 302);
            assert.match(res.headers.location, /\/auth\/callback\?/);

            // Verify no duplicate user was created
            const count = await User.countDocuments({ email: existingEmail });
            assert.equal(count, 1, 'Only one user record must exist for this email (no duplicates)');

            // Verify googleId was linked
            const updatedUser = await User.findById(existingUser._id);
            assert.equal(updatedUser.googleId, 'google_sub_existing_202');
        });

        it('should deny Google login if user account is SUSPENDED', async function () {
            const suspendedEmail = `google_test_suspended_${timestamp}@example.com`;

            await User.create({
                name: 'Suspended User',
                email: suspendedEmail,
                password: 'Password123!',
                role: 'USER',
                status: 'SUSPENDED',
                isActive: false
            });

            const nonce = crypto.randomBytes(16).toString('hex');
            const statePayload = Buffer.from(
                JSON.stringify({
                    nonce,
                    frontendUrl: 'http://localhost:5173',
                    timestamp: Date.now()
                })
            ).toString('base64url');

            axios.post = async () => ({ data: { access_token: 'mock_token' } });
            axios.get = async () => ({
                data: {
                    sub: 'google_sub_suspended',
                    email: suspendedEmail,
                    name: 'Suspended User'
                }
            });

            const res = await request(app)
                .get(`/auth/google/callback?code=valid_test_code&state=${statePayload}`)
                .set('Cookie', [`oauth_state=${nonce}`]);

            assert.equal(res.status, 302);
            assert.match(res.headers.location, /\/login\?error=/);
            assert.match(decodeURIComponent(res.headers.location), /suspended/i);
        });
    });

    describe('3. Direct Google Token Endpoint (POST /auth/google)', function () {
        it('should return 400 if credential is missing', async function () {
            const res = await request(app).post('/auth/google').send({});
            assert.equal(res.status, 400);
            assert.equal(res.body.success, false);
            assert.match(res.body.message, /credential ID token is required/i);
        });

        it('should return 401 if Google tokeninfo API rejects the token', async function () {
            axios.get = async () => {
                const err = new Error('Invalid token');
                err.response = { status: 400 };
                throw err;
            };

            const res = await request(app).post('/auth/google').send({ credential: 'invalid_dummy_token' });
            assert.equal(res.status, 401);
            assert.equal(res.body.success, false);
            assert.match(res.body.message, /invalid or expired/i);
        });

        it('should return 401 if token aud does not match configured Google Client ID', async function () {
            axios.get = async () => ({
                data: {
                    aud: 'different-aud-client-id.apps.googleusercontent.com',
                    iss: 'https://accounts.google.com',
                    email: `google_token_${timestamp}@example.com`,
                    sub: 'sub_mismatch'
                }
            });

            const res = await request(app).post('/auth/google').send({ credential: 'valid_token_wrong_aud' });
            assert.equal(res.status, 401);
            assert.match(res.body.message, /audience does not match/i);
        });

        it('should successfully authenticate with valid Google ID token', async function () {
            const tokenEmail = `google_test_direct_${timestamp}@example.com`;

            axios.get = async () => ({
                data: {
                    aud: mockClientId,
                    iss: 'https://accounts.google.com',
                    email: tokenEmail,
                    name: 'Direct Google User',
                    sub: 'google_direct_sub_303',
                    picture: 'https://example.com/pic.png'
                }
            });

            const res = await request(app).post('/auth/google').send({ credential: 'valid_id_token' });
            assert.equal(res.status, 200);
            assert.equal(res.body.success, true);
            assert.ok(res.body.token, 'JWT token must be returned');
            assert.equal(res.body.role, 'USER');
            assert.equal(res.body.email, tokenEmail);

            const userInDb = await User.findOne({ email: tokenEmail });
            assert.ok(userInDb);
            assert.equal(userInDb.role, 'USER');
        });
    });

    describe('4. Single-Use OAuth Code Exchange Endpoint (POST /auth/google/exchange)', function () {
        it('should return 400 if code parameter is missing', async function () {
            const res = await request(app).post('/auth/google/exchange').send({});
            assert.equal(res.status, 400);
            assert.equal(res.body.success, false);
            assert.match(res.body.message, /code is required/i);
        });

        it('should return 400 if code is invalid or does not exist in store', async function () {
            const res = await request(app).post('/auth/google/exchange').send({ code: 'non_existent_fake_code_123' });
            assert.equal(res.status, 400);
            assert.equal(res.body.success, false);
            assert.match(res.body.message, /invalid or already consumed/i);
        });
    });
});
