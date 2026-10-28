import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../index.js';
import connectDB from '../config/db.js';
import User from '../models/user.model.js';
import ExpertProfile from '../models/ExpertProfile.models.js';

describe('Administrator Security & Dashboard Tests', function () {
  this.timeout(15000);

  const timestamp = Date.now();
  const testAdminEmail = `admin_${timestamp}@advisory.com`;
  const testRegularUserEmail = `user_${timestamp}@example.com`;
  const testExpertCandidateEmail = `candidate_${timestamp}@example.com`;
  const testPassword = 'AdminPassword123!';

  let testAdminId;
  let testRegularUserId;
  let testExpertUserId;
  let testExpertProfileId;
  let adminToken;
  let regularUserToken;

  before(async function () {
    await connectDB();

    // Provision an admin account directly (simulating controlled setup process)
    const adminUser = new User({
      name: 'Test Administrator',
      email: testAdminEmail,
      password: testPassword, // will be verified with bcrypt if hashed or we can use signup + upgrade
      role: 'ADMIN',
      isEmailVerified: true,
      isVerified: true,
      isActive: true,
    });
    // bcrypt hash the password
    const bcrypt = (await import('bcryptjs')).default;
    const salt = await bcrypt.genSalt(10);
    adminUser.password = await bcrypt.hash(testPassword, salt);
    await adminUser.save();
    testAdminId = adminUser._id;

    // Create a regular user
    const regUser = new User({
      name: 'Normal User',
      email: testRegularUserEmail,
      password: await bcrypt.hash(testPassword, salt),
      role: 'USER',
      isEmailVerified: true,
      isVerified: true,
      isActive: true,
    });
    await regUser.save();
    testRegularUserId = regUser._id;

    // Create a pending expert candidate
    const expertCandidate = new User({
      name: 'Expert Candidate',
      email: testExpertCandidateEmail,
      password: await bcrypt.hash(testPassword, salt),
      role: 'EXPERT',
      isEmailVerified: true,
      isVerified: true,
      isActive: true,
    });
    await expertCandidate.save();
    testExpertUserId = expertCandidate._id;

    const profile = new ExpertProfile({
      userId: expertCandidate._id,
      headline: 'Candidate Advisor',
      bio: 'Testing candidate',
      qualification: 'PhD',
      experienceYears: 5,
      verificationStatus: 'PENDING',
      isVerified: false,
    });
    await profile.save();
    testExpertProfileId = profile._id;
  });

  after(async function () {
    if (testAdminId) await User.findByIdAndDelete(testAdminId);
    if (testRegularUserId) await User.findByIdAndDelete(testRegularUserId);
    if (testExpertUserId) await User.findByIdAndDelete(testExpertUserId);
    if (testExpertProfileId) await ExpertProfile.findByIdAndDelete(testExpertProfileId);
  });

  describe('1. Role Privilege Enforcement & Admin Login Flow', function () {
    it('should PREVENT public signups from assigning themselves the ADMIN role', async function () {
      const res = await request(app)
        .post('/auth/signup')
        .send({
          name: 'Hacker User',
          email: `hacker_${timestamp}@example.com`,
          password: 'Password123!',
          role: 'ADMIN', // Attacker attempts to become admin
        });

      assert.equal(res.status, 201);
      const hackerUser = await User.findOne({ email: `hacker_${timestamp}@example.com` });
      assert.ok(hackerUser);
      // Must NOT be ADMIN
      assert.equal(hackerUser.role, 'USER');
      await User.findByIdAndDelete(hackerUser._id);
    });

    it('should DENY normal user trying to log in via Administrator Login', async function () {
      const res = await request(app)
        .post('/auth/login')
        .send({
          email: testRegularUserEmail,
          password: testPassword,
          loginType: 'ADMIN',
        });

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Administrator privileges required/i);
    });

    it('should ALLOW authorized administrator to log in via Administrator Login', async function () {
      const res = await request(app)
        .post('/auth/login')
        .send({
          email: testAdminEmail,
          password: testPassword,
          loginType: 'ADMIN',
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.role, 'ADMIN');
      assert.ok(res.body.token);
      adminToken = res.body.token;

      // Also get regular user token for testing permission barriers
      const userRes = await request(app)
        .post('/auth/login')
        .send({
          email: testRegularUserEmail,
          password: testPassword,
          loginType: 'USER',
        });
      regularUserToken = userRes.body.token;
    });
  });

  describe('2. Server-side Protection on Admin Endpoints', function () {
    it('should reject unauthenticated access to admin endpoints with 401', async function () {
      const res = await request(app).get('/admin/stats');
      assert.equal(res.status, 401);
    });

    it('should reject normal user access to admin endpoints with 403', async function () {
      const res = await request(app)
        .get('/admin/stats')
        .set('Authorization', `Bearer ${regularUserToken}`);

      assert.equal(res.status, 403);
      assert.match(res.body.message, /Admin privileges required/i);
    });

    it('should allow administrator access to /admin/stats', async function () {
      const res = await request(app)
        .get('/admin/stats')
        .set('Authorization', `Bearer ${adminToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(res.body.stats);
    });
  });

  describe('3. User Management Operations', function () {
    it('should allow admin to view all registered users', async function () {
      const res = await request(app)
        .get('/admin/users')
        .set('Authorization', `Bearer ${adminToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(Array.isArray(res.body.data));
    });

    it('should allow admin to suspend and reactivate a user account', async function () {
      // Suspend
      const suspendRes = await request(app)
        .patch(`/admin/users/${testRegularUserId}/suspend`)
        .set('Authorization', `Bearer ${adminToken}`);

      assert.equal(suspendRes.status, 200);
      assert.equal(suspendRes.body.data.status, 'SUSPENDED');
      assert.equal(suspendRes.body.data.isActive, false);

      // Verify suspended user cannot log in
      const loginAttempt = await request(app)
        .post('/auth/login')
        .send({
          email: testRegularUserEmail,
          password: testPassword,
          loginType: 'USER',
        });
      assert.equal(loginAttempt.status, 403);
      assert.match(loginAttempt.body.message, /deactivated or suspended/i);

      // Reactivate
      const activateRes = await request(app)
        .patch(`/admin/users/${testRegularUserId}/activate`)
        .set('Authorization', `Bearer ${adminToken}`);

      assert.equal(activateRes.status, 200);
      assert.equal(activateRes.body.data.status, 'ACTIVE');
      assert.equal(activateRes.body.data.isActive, true);
    });

    it('should allow admin to update user roles securely', async function () {
      const res = await request(app)
        .patch(`/admin/users/${testRegularUserId}/role`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'EXPERT' });

      assert.equal(res.status, 200);
      assert.equal(res.body.data.role, 'EXPERT');

      // Revert back to USER
      await request(app)
        .patch(`/admin/users/${testRegularUserId}/role`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'USER' });
    });
  });

  describe('4. Expert Management Operations', function () {
    it('should allow admin to view all registered experts', async function () {
      const res = await request(app)
        .get('/admin/experts')
        .set('Authorization', `Bearer ${adminToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(Array.isArray(res.body.data));
    });

    it('should allow admin to verify and revoke expert access', async function () {
      // Verify
      const verifyRes = await request(app)
        .patch(`/admin/experts/${testExpertProfileId}/verify`)
        .set('Authorization', `Bearer ${adminToken}`);

      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.body.data.isVerified, true);
      assert.equal(verifyRes.body.data.verificationStatus, 'VERIFIED');

      // Revoke
      const revokeRes = await request(app)
        .patch(`/admin/experts/${testExpertProfileId}/revoke`)
        .set('Authorization', `Bearer ${adminToken}`);

      assert.equal(revokeRes.status, 200);
      assert.equal(revokeRes.body.data.isVerified, false);
      assert.equal(revokeRes.body.data.verificationStatus, 'REJECTED');
    });
  });
});
