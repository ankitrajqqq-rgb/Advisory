import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../index.js';
import connectDB from '../config/db.js';
import User from '../models/user.model.js';

describe('Email OTP Verification & Resend Flow Tests', function () {
  this.timeout(20000);

  const timestamp = Date.now();
  const testEmail = `otp_test_${timestamp}@example.com`;
  const testPassword = 'Password123!';
  let testUserId;
  let validOtp;

  before(async function () {
    await connectDB();
  });

  after(async function () {
    if (testUserId) {
      await User.findByIdAndDelete(testUserId);
    }
  });

  describe('1. Signup & Initial OTP Generation', function () {
    it('should register a new user and generate a 6-digit OTP and expiration', async function () {
      const res = await request(app)
        .post('/auth/signup')
        .send({
          name: 'OTP Test User',
          email: testEmail,
          password: testPassword,
          role: 'USER',
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);

      const user = await User.findOne({ email: testEmail });
      assert.ok(user, 'User should exist in database');
      testUserId = user._id;

      assert.equal(user.isEmailVerified, false);
      assert.equal(user.isVerified, false);
      assert.ok(user.otp, 'User should have an OTP generated');
      assert.match(user.otp, /^\d{6}$/, 'OTP should be exactly 6 digits');
      assert.ok(user.otpExpires, 'User should have an OTP expiration date');
      assert.ok(user.otpExpires.getTime() > Date.now(), 'OTP expiry should be in the future');
      assert.ok(user.otpLastSent, 'User should have otpLastSent timestamp');

      validOtp = user.otp;
    });

    it('should prevent unverified user from logging in', async function () {
      const res = await request(app)
        .post('/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
          loginType: 'USER',
        });

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /verify your email/i);
    });
  });

  describe('2. Validation & Error Handling on /auth/verify-otp', function () {
    it('should reject verification if email is missing', async function () {
      const res = await request(app)
        .post('/auth/verify-otp')
        .send({
          otp: '123456',
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /email.*required/i);
    });

    it('should reject verification if OTP is missing', async function () {
      const res = await request(app)
        .post('/auth/verify-otp')
        .send({
          email: testEmail,
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /otp.*required/i);
    });

    it('should reject verification if OTP format is invalid (not 6 digits)', async function () {
      const res = await request(app)
        .post('/auth/verify-otp')
        .send({
          email: testEmail,
          otp: '1234',
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /6 digits/i);
    });

    it('should reject verification for non-existent email', async function () {
      const res = await request(app)
        .post('/auth/verify-otp')
        .send({
          email: 'nonexistent_account_9999@example.com',
          otp: '123456',
        });

      assert.equal(res.status, 404);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /user not found/i);
    });

    it('should reject verification if OTP is incorrect', async function () {
      const wrongOtp = validOtp === '999999' ? '888888' : '999999';
      const res = await request(app)
        .post('/auth/verify-otp')
        .send({
          email: testEmail,
          otp: wrongOtp,
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /invalid or expired otp/i);

      // Verify user remains unverified
      const user = await User.findById(testUserId);
      assert.equal(user.isEmailVerified, false);
    });

    it('should reject verification if OTP is expired', async function () {
      const user = await User.findById(testUserId);
      const currentOtp = validOtp || user?.otp || '123456';

      // Simulate expired OTP
      await User.findByIdAndUpdate(testUserId, {
        otp: currentOtp,
        otpExpires: new Date(Date.now() - 1000),
      });

      const res = await request(app)
        .post('/auth/verify-otp')
        .send({
          email: testEmail,
          otp: currentOtp,
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /invalid or expired otp/i);
    });
  });

  describe('3. Resend OTP Flow & Rate Limiting on /auth/resend-otp', function () {
    it('should reject resend request if email is missing', async function () {
      const res = await request(app)
        .post('/auth/resend-otp')
        .send({});

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /email is required/i);
    });

    it('should reject resend request for non-existent email', async function () {
      const res = await request(app)
        .post('/auth/resend-otp')
        .send({ email: 'nonexistent_user_12345@example.com' });

      assert.equal(res.status, 404);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /user not found/i);
    });

    it('should successfully resend a new OTP when outside cooldown', async function () {
      // Ensure cooldown is expired by backdating otpLastSent
      await User.findByIdAndUpdate(testUserId, {
        otpLastSent: new Date(Date.now() - 65 * 1000),
      });

      const res = await request(app)
        .post('/auth/resend-otp')
        .send({ email: testEmail });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.match(res.body.message, /new verification otp has been sent/i);

      // Verify database updated with fresh OTP and fresh expiry
      const updatedUser = await User.findById(testUserId);
      assert.ok(updatedUser.otp);
      assert.match(updatedUser.otp, /^\d{6}$/);
      assert.ok(updatedUser.otpExpires.getTime() > Date.now());
      assert.ok(updatedUser.otpLastSent.getTime() > Date.now() - 5000);

      validOtp = updatedUser.otp;
    });

    it('should enforce 60-second cooldown on repeated resend requests (rate limiting)', async function () {
      // Immediately request resend again
      const res = await request(app)
        .post('/auth/resend-otp')
        .send({ email: testEmail });

      assert.equal(res.status, 429);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /please wait \d+ seconds? before requesting a new otp/i);
    });
  });

  describe('4. Successful Verification & Post-Verification Protections', function () {
    it('should successfully verify email when correct email and valid OTP are provided', async function () {
      const user = await User.findById(testUserId);
      const currentValidOtp = validOtp || user?.otp;

      const res = await request(app)
        .post('/auth/verify-otp')
        .send({
          email: testEmail,
          otp: currentValidOtp,
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.match(res.body.message, /verified successfully/i);

      // Verify database flags
      const verifiedUser = await User.findById(testUserId);
      assert.equal(verifiedUser.isEmailVerified, true);
      assert.equal(verifiedUser.isVerified, true);
      assert.equal(verifiedUser.otp, undefined);
      assert.equal(verifiedUser.otpExpires, undefined);
    });

    it('should allow verified user to log in successfully', async function () {
      const res = await request(app)
        .post('/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
          loginType: 'USER',
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(res.body.token);
    });

    it('should reject verification attempts on an already-verified user account', async function () {
      const res = await request(app)
        .post('/auth/verify-otp')
        .send({
          email: testEmail,
          otp: '123456',
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /already verified/i);
    });

    it('should reject resend OTP requests on an already-verified user account', async function () {
      const res = await request(app)
        .post('/auth/resend-otp')
        .send({
          email: testEmail,
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /already verified/i);
    });
  });
});
