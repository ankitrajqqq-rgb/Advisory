import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../index.js';
import connectDB from '../config/db.js';
import mongoose from 'mongoose';
import User from '../models/user.model.js';
import ExpertProfile from '../models/ExpertProfile.models.js';

describe('Expert Registration & Login Security Tests', function () {
  this.timeout(15000);

  const timestamp = Date.now();
  const testUserEmail = `testuser_${timestamp}@example.com`;
  const testExpertEmail = `testexpert_${timestamp}@example.com`;
  const testPassword = 'Password123!';

  let testUserId;
  let testExpertId;
  let testExpertProfileId;
  let normalUserToken;
  let verifiedExpertToken;

  before(async function () {
    await connectDB();
  });

  after(async function () {
    // Clean up created test data
    if (testUserId) await User.findByIdAndDelete(testUserId);
    if (testExpertId) await User.findByIdAndDelete(testExpertId);
    if (testExpertProfileId) await ExpertProfile.findByIdAndDelete(testExpertProfileId);
  });

  describe('1. Normal User Registration & Verification', function () {
    it('should register a normal user', async function () {
      const res = await request(app)
        .post('/auth/signup')
        .send({
          name: 'Regular Test User',
          email: testUserEmail,
          password: testPassword,
          role: 'USER',
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);

      const user = await User.findOne({ email: testUserEmail });
      assert.ok(user);
      testUserId = user._id;

      // Manually verify email for testing login
      user.isEmailVerified = true;
      user.isVerified = true;
      await user.save();
    });

    it('should allow normal user to log in via Client Login (loginType: USER)', async function () {
      const res = await request(app)
        .post('/auth/login')
        .send({
          email: testUserEmail,
          password: testPassword,
          loginType: 'USER',
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.role, 'USER');
      assert.ok(res.body.token);
      normalUserToken = res.body.token;
    });

    it('should DENY normal user trying to log in via Expert Login (loginType: EXPERT)', async function () {
      const res = await request(app)
        .post('/auth/login')
        .send({
          email: testUserEmail,
          password: testPassword,
          loginType: 'EXPERT',
        });

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Access denied.*expert privileges/i);
    });
  });

  describe('2. Expert Registration Flow', function () {
    it('should register an expert with PENDING status and unverified', async function () {
      const res = await request(app)
        .post('/auth/expert-register')
        .send({
          name: 'Expert Test Advisor',
          email: testExpertEmail,
          password: testPassword,
          phone: '+91 9999999999',
          headline: 'Senior Wealth Consultant',
          qualification: 'MBA, CFA',
          experienceYears: 10,
          languages: ['English', 'Hindi'],
          expertise: ['Finance', 'Investments'],
          bio: '10 years helping clients grow wealth safely.',
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);

      const expertUser = await User.findOne({ email: testExpertEmail });
      assert.ok(expertUser);
      assert.equal(expertUser.role, 'EXPERT');
      testExpertId = expertUser._id;

      const profile = await ExpertProfile.findOne({ userId: expertUser._id });
      assert.ok(profile);
      assert.equal(profile.headline, 'Senior Wealth Consultant');
      assert.equal(profile.verificationStatus, 'PENDING');
      assert.equal(profile.isVerified, false);
      testExpertProfileId = profile._id;

      // Mark email verified (like after entering OTP)
      expertUser.isEmailVerified = true;
      expertUser.isVerified = true;
      await expertUser.save();
    });

    it('should DENY unapproved expert login with pending approval message', async function () {
      const res = await request(app)
        .post('/auth/login')
        .send({
          email: testExpertEmail,
          password: testPassword,
          loginType: 'EXPERT',
        });

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /pending admin approval/i);
    });

    it('should DENY unapproved expert login if attempting Client Login', async function () {
      const res = await request(app)
        .post('/auth/login')
        .send({
          email: testExpertEmail,
          password: testPassword,
          loginType: 'USER',
        });

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /registered as an expert/i);
    });
  });

  describe('3. Expert Approval & Protected Routes Verification', function () {
    it('should ALLOW expert login once admin verifies the profile', async function () {
      // Simulate admin verification
      await ExpertProfile.findByIdAndUpdate(testExpertProfileId, {
        isVerified: true,
        verificationStatus: 'VERIFIED',
      });

      const res = await request(app)
        .post('/auth/login')
        .send({
          email: testExpertEmail,
          password: testPassword,
          loginType: 'EXPERT',
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.role, 'EXPERT');
      assert.ok(res.body.token);
      verifiedExpertToken = res.body.token;
    });

    it('should DENY normal user access to expert-dashboard endpoint', async function () {
      const res = await request(app)
        .get('/expert-dashboard')
        .set('Authorization', `Bearer ${normalUserToken}`);

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Expert privileges required/i);
    });

    it('should ALLOW verified expert access to expert-dashboard endpoint', async function () {
      const res = await request(app)
        .get('/expert-dashboard')
        .set('Authorization', `Bearer ${verifiedExpertToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(res.body.data);
    });
  });
});
