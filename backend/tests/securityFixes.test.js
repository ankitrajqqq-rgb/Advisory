import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../index.js';
import connectDB from '../config/db.js';
import User from '../models/user.model.js';
import ExpertProfile from '../models/ExpertProfile.models.js';
import Category from '../models/ExpertCategory.models.js';
import Service from '../models/Service.models.js';
import Booking from '../models/Booking.models.js';
import Payment from '../models/Payment.models.js';
import Notification from '../models/Notification.models.js';
import Conversation from '../models/Conversation.models.js';
import Message from '../models/Message.models.js';
import { resetRateLimiter } from '../middlewares/rateLimiter.js';

describe('Security Fixes Automated Test Suite (Phase 3)', function () {
  this.timeout(30000);

  const timestamp = Date.now();
  const testPassword = 'Password123!';

  // Users
  let userA, userB, userC, otpTestUser;
  let tokenA, tokenB, tokenC;
  let expertProfile;
  let testCategory;
  let testService;
  let testConversation;
  let testMessage;
  let testBooking;
  let testPayment;

  const razorpayOrderId = `order_sec_${timestamp}`;
  const razorpayPaymentId = `pay_sec_${timestamp}`;

  const calculateSignature = (orderId, paymentId) => {
    return crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
  };

  before(async function () {
    await connectDB();
    resetRateLimiter();

    // 1. Participant A (Client)
    userA = await User.create({
      name: 'Client User A',
      email: `client_a_${timestamp}@example.com`,
      password: testPassword,
      role: 'USER',
      isEmailVerified: true,
      isVerified: true,
      isActive: true,
    });
    tokenA = jwt.sign({ id: userA._id, role: userA.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

    // 2. Participant B (Expert)
    userB = await User.create({
      name: 'Expert User B',
      email: `expert_b_${timestamp}@example.com`,
      password: testPassword,
      role: 'EXPERT',
      isEmailVerified: true,
      isVerified: true,
      isActive: true,
    });
    tokenB = jwt.sign({ id: userB._id, role: userB.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

    // 3. Outsider C (Attacker / Non-participant)
    userC = await User.create({
      name: 'Attacker User C',
      email: `attacker_c_${timestamp}@example.com`,
      password: testPassword,
      role: 'USER',
      isEmailVerified: true,
      isVerified: true,
      isActive: true,
    });
    tokenC = jwt.sign({ id: userC._id, role: userC.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

    // 4. Expert Profile for User B
    expertProfile = await ExpertProfile.create({
      userId: userB._id,
      headline: 'Certified Security Architect',
      bio: 'Cybersecurity advisor.',
      qualification: 'M.S. Cybersecurity',
      experienceYears: 8,
      languages: ['English'],
      expertise: ['Application Security'],
      verificationStatus: 'VERIFIED',
      isVerified: true,
    });

    // 5. Category and Service
    testCategory = await Category.create({
      name: `Security Category ${timestamp}`,
      description: 'Security testing category',
    });

    testService = await Service.create({
      expertId: expertProfile._id,
      categoryId: testCategory._id,
      title: 'Security Consultation',
      description: 'Comprehensive code security review',
      price: 1500,
      duration: 45,
      status: 'ACTIVE',
    });

    // 6. Legitimate Conversation between User A and User B
    testConversation = await Conversation.create({
      participants: [userA._id, userB._id],
      expertId: expertProfile._id,
      lastMessage: 'Initial message',
      lastMessageTime: new Date(),
    });

    testMessage = await Message.create({
      conversationId: testConversation._id,
      sender: userA._id,
      text: 'Confidential client inquiry.',
    });

    // 7. Booking owned by User A
    testBooking = await Booking.create({
      userId: userA._id,
      expertId: expertProfile._id,
      serviceId: testService._id,
      scheduledAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      amount: testService.price,
      paymentStatus: 'PENDING',
      bookingStatus: 'PENDING',
    });

    // 8. Payment order matching Booking
    testPayment = await Payment.create({
      userId: userA._id,
      bookingId: testBooking._id,
      razorpayOrderId,
      amount: testService.price,
      paymentStatus: 'PENDING',
    });

    // 9. OTP Test User for brute-force and lockout testing
    otpTestUser = await User.create({
      name: 'OTP Lockout Tester',
      email: `otp_lockout_${timestamp}@example.com`,
      password: testPassword,
      role: 'USER',
      otp: '777888',
      otpExpires: new Date(Date.now() + 10 * 60 * 1000),
      otpLastSent: new Date(Date.now() - 70 * 1000), // outside 60s cooldown
      otpAttempts: 0,
      isEmailVerified: false,
      isVerified: false,
      isActive: true,
    });
  });

  after(async function () {
    resetRateLimiter();

    // Clean up all test fixtures
    if (testBooking) {
      await Notification.deleteMany({ bookingId: testBooking._id });
      await Payment.deleteMany({ bookingId: testBooking._id });
      await Booking.findByIdAndDelete(testBooking._id);
    }
    if (testConversation) {
      await Message.deleteMany({ conversationId: testConversation._id });
      await Conversation.findByIdAndDelete(testConversation._id);
    }
    if (testService) await Service.findByIdAndDelete(testService._id);
    if (testCategory) await Category.findByIdAndDelete(testCategory._id);
    if (expertProfile) await ExpertProfile.findByIdAndDelete(expertProfile._id);
    if (userA) await User.findByIdAndDelete(userA._id);
    if (userB) await User.findByIdAndDelete(userB._id);
    if (userC) await User.findByIdAndDelete(userC._id);
    if (otpTestUser) await User.findByIdAndDelete(otpTestUser._id);
  });

  // =========================================================================
  // 1. CHAT IDOR SECURITY TESTS
  // =========================================================================
  describe('1. Chat IDOR Protection (chatController.js)', function () {
    it('should ALLOW a legitimate conversation participant to read messages', async function () {
      const res = await request(app)
        .get(`/chat/messages/${testConversation._id}`)
        .set('Authorization', `Bearer ${tokenA}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(Array.isArray(res.body.data));
      assert.ok(res.body.data.length >= 1);
      assert.equal(res.body.data[0].text, 'Confidential client inquiry.');
    });

    it('should DENY an unauthorized non-participant from reading messages with 403 Forbidden', async function () {
      const res = await request(app)
        .get(`/chat/messages/${testConversation._id}`)
        .set('Authorization', `Bearer ${tokenC}`); // User C is NOT a participant

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Access denied|not a participant/i);
    });

    it('should ALLOW a legitimate conversation participant to send a message', async function () {
      const res = await request(app)
        .post('/chat/message')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          conversationId: testConversation._id,
          text: 'Hello from participant A',
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.text, 'Hello from participant A');
    });

    it('should DENY an unauthorized non-participant from sending a message with 403 Forbidden', async function () {
      const res = await request(app)
        .post('/chat/message')
        .set('Authorization', `Bearer ${tokenC}`) // User C is NOT a participant
        .send({
          conversationId: testConversation._id,
          text: 'Attacker injection message',
        });

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Access denied|not a participant/i);

      // Verify attacker message was NOT saved in database
      const injectedMsg = await Message.findOne({ text: 'Attacker injection message' });
      assert.equal(injectedMsg, null, 'Attacker message must never be stored');
    });

    it('should reject invalid conversation ID format with 400', async function () {
      const res = await request(app)
        .get('/chat/messages/not-a-valid-object-id')
        .set('Authorization', `Bearer ${tokenA}`);

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Invalid conversation ID format/i);
    });

    it('should reject non-existent conversation ID with 404', async function () {
      const fakeId = '507f1f77bcf86cd799439011';
      const res = await request(app)
        .get(`/chat/messages/${fakeId}`)
        .set('Authorization', `Bearer ${tokenA}`);

      assert.equal(res.status, 404);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Conversation not found/i);
    });
  });

  // =========================================================================
  // 2. RAZORPAY PAYMENT VERIFICATION SECURITY TESTS
  // =========================================================================
  describe('2. Razorpay Payment Verification Security (paymentController.js)', function () {
    it('should reject verification if required parameters are missing (400)', async function () {
      const res = await request(app)
        .post('/payments/verify-payment')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          bookingId: testBooking._id,
          // Missing order_id, payment_id, signature
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Missing required payment verification parameters/i);
    });

    it('should reject forged/invalid HMAC signature with 400', async function () {
      const validSig = calculateSignature(razorpayOrderId, razorpayPaymentId);
      // Tamper signature by modifying the last hex character
      const forgedSig = validSig.slice(0, -1) + (validSig.endsWith('a') ? 'b' : 'a');

      const res = await request(app)
        .post('/payments/verify-payment')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: forgedSig,
          bookingId: testBooking._id,
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Invalid payment signature/i);
    });

    it('should safely reject malformed or wrong-length signatures without throwing RangeError (400)', async function () {
      const res = await request(app)
        .post('/payments/verify-payment')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: 'short', // Not a 64-char hex string
          bookingId: testBooking._id,
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Invalid payment signature/i);
    });

    it('should DENY an attacker from verifying another user\'s booking with 403 Forbidden', async function () {
      const validSig = calculateSignature(razorpayOrderId, razorpayPaymentId);

      const res = await request(app)
        .post('/payments/verify-payment')
        .set('Authorization', `Bearer ${tokenC}`) // User C tries to confirm User A's booking
        .send({
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: validSig,
          bookingId: testBooking._id,
        });

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Access denied|do not own this booking/i);
    });

    it('should reject verification when order ID does not match booking payment record (404)', async function () {
      const mismatchedOrderId = 'order_mismatched_99999';
      const validSigForMismatched = calculateSignature(mismatchedOrderId, razorpayPaymentId);

      const res = await request(app)
        .post('/payments/verify-payment')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          razorpay_order_id: mismatchedOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: validSigForMismatched,
          bookingId: testBooking._id,
        });

      assert.equal(res.status, 404);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Matching payment order not found/i);
    });

    it('should reject verification when payment record is completely missing (404)', async function () {
      // Create a temporary booking without a payment record
      const tempBooking = await Booking.create({
        userId: userA._id,
        expertId: expertProfile._id,
        serviceId: testService._id,
        scheduledAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        amount: testService.price,
        paymentStatus: 'PENDING',
        bookingStatus: 'PENDING',
      });

      const tempOrderId = 'order_nonexistent_record';
      const tempSig = calculateSignature(tempOrderId, razorpayPaymentId);

      const res = await request(app)
        .post('/payments/verify-payment')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          razorpay_order_id: tempOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: tempSig,
          bookingId: tempBooking._id,
        });

      await Booking.findByIdAndDelete(tempBooking._id);

      assert.equal(res.status, 404);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Matching payment order not found/i);
    });

    it('should successfully verify valid payment and transition booking to CONFIRMED and payment to SUCCESS (200)', async function () {
      const validSig = calculateSignature(razorpayOrderId, razorpayPaymentId);

      const res = await request(app)
        .post('/payments/verify-payment')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: validSig,
          bookingId: testBooking._id,
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.match(res.body.message, /Payment verified successfully/i);

      // Verify database state transitions
      const updatedBooking = await Booking.findById(testBooking._id);
      assert.equal(updatedBooking.paymentStatus, 'PAID');
      assert.equal(updatedBooking.bookingStatus, 'CONFIRMED');

      const updatedPayment = await Payment.findOne({ bookingId: testBooking._id });
      assert.equal(updatedPayment.paymentStatus, 'SUCCESS');
      assert.equal(updatedPayment.razorpayPaymentId, razorpayPaymentId);
    });

    it('should reject replay/duplicate verification on already confirmed booking with 400', async function () {
      const validSig = calculateSignature(razorpayOrderId, razorpayPaymentId);

      // Attempt second confirmation with same parameters
      const res = await request(app)
        .post('/payments/verify-payment')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: validSig,
          bookingId: testBooking._id,
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /already been paid and confirmed/i);
    });

    it('should handle simultaneous concurrent verification requests safely: exactly ONE succeeds and notifications are idempotent', async function () {
      // 1. Create a fresh test booking for concurrent race condition testing
      const concurrentBooking = await Booking.create({
        userId: userA._id,
        expertId: expertProfile._id,
        serviceId: testService._id,
        scheduledAt: new Date(Date.now() + 96 * 60 * 60 * 1000),
        amount: testService.price,
        paymentStatus: 'PENDING',
        bookingStatus: 'PENDING',
      });

      const concurrentOrderId = `order_race_${Date.now()}`;
      const concurrentPaymentId = `pay_race_${Date.now()}`;
      const validSig = calculateSignature(concurrentOrderId, concurrentPaymentId);

      await Payment.create({
        userId: userA._id,
        bookingId: concurrentBooking._id,
        razorpayOrderId: concurrentOrderId,
        amount: testService.price,
        paymentStatus: 'PENDING',
      });

      // 2. Fire two verification requests simultaneously via Promise.all
      const [res1, res2] = await Promise.all([
        request(app)
          .post('/payments/verify-payment')
          .set('Authorization', `Bearer ${tokenA}`)
          .send({
            razorpay_order_id: concurrentOrderId,
            razorpay_payment_id: concurrentPaymentId,
            razorpay_signature: validSig,
            bookingId: concurrentBooking._id,
          }),
        request(app)
          .post('/payments/verify-payment')
          .set('Authorization', `Bearer ${tokenA}`)
          .send({
            razorpay_order_id: concurrentOrderId,
            razorpay_payment_id: concurrentPaymentId,
            razorpay_signature: validSig,
            bookingId: concurrentBooking._id,
          }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      // Exactly one must succeed (200) and the other must be rejected (400)
      assert.deepEqual(statuses, [200, 400], 'One request must succeed with 200, the other must fail with 400');

      // 3. Verify exactly ONE client notification and ONE expert notification exist (no duplicate inserts)
      const clientNotifCount = await Notification.countDocuments({
        bookingId: concurrentBooking._id,
        type: 'PAYMENT',
      });
      const expertNotifCount = await Notification.countDocuments({
        bookingId: concurrentBooking._id,
        type: 'BOOKING',
      });

      assert.equal(clientNotifCount, 1, 'Exactly one client notification must be created');
      assert.equal(expertNotifCount, 1, 'Exactly one expert notification must be created');

      // Cleanup
      await Notification.deleteMany({ bookingId: concurrentBooking._id });
      await Payment.deleteMany({ bookingId: concurrentBooking._id });
      await Booking.findByIdAndDelete(concurrentBooking._id);
    });
  });

  // =========================================================================
  // 3. OTP & AUTHENTICATION ABUSE PREVENTION TESTS
  // =========================================================================
  describe('3. OTP & Abuse Prevention (authController.js & rateLimiter.js)', function () {
    it('should return remaining attempt count on failed OTP attempt', async function () {
      const res = await request(app)
        .post('/auth/verify-otp')
        .set('x-bypass-rate-limit', 'true')
        .send({
          email: otpTestUser.email,
          otp: '000001',
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /4 attempts remaining/i);

      const user = await User.findById(otpTestUser._id);
      assert.equal(user.otpAttempts, 1);
    });

    it('should enforce 5-attempt limit: 5th failure invalidates OTP and returns 429', async function () {
      // Perform attempts 2, 3, 4
      for (let i = 2; i <= 4; i++) {
        const res = await request(app)
          .post('/auth/verify-otp')
          .set('x-bypass-rate-limit', 'true')
          .send({
            email: otpTestUser.email,
            otp: `00000${i}`,
          });
        assert.equal(res.status, 400);
      }

      // 5th failed attempt should trigger lockout
      const resLockout = await request(app)
        .post('/auth/verify-otp')
        .set('x-bypass-rate-limit', 'true')
        .send({
          email: otpTestUser.email,
          otp: '000005',
        });

      assert.equal(resLockout.status, 429);
      assert.equal(resLockout.body.success, false);
      assert.match(resLockout.body.message, /Too many failed attempts.*invalidated/i);

      // Verify OTP has been completely cleared in database
      const lockedUser = await User.findById(otpTestUser._id);
      assert.equal(lockedUser.otp, undefined, 'OTP must be removed on lockout');
      assert.equal(lockedUser.otpExpires, undefined, 'OTP expiry must be removed on lockout');
      assert.ok(lockedUser.otpAttempts >= 5);
    });

    it('should reject further verification attempts on locked out user with 429', async function () {
      const res = await request(app)
        .post('/auth/verify-otp')
        .set('x-bypass-rate-limit', 'true')
        .send({
          email: otpTestUser.email,
          otp: '777888', // Original OTP is now invalidated
        });

      assert.equal(res.status, 429);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Too many failed attempts/i);
    });

    it('should reset otpAttempts to 0 when resending OTP', async function () {
      // Ensure cooldown passed
      await User.findByIdAndUpdate(otpTestUser._id, {
        otpLastSent: new Date(Date.now() - 75 * 1000),
      });

      const res = await request(app)
        .post('/auth/resend-otp')
        .set('x-bypass-rate-limit', 'true')
        .send({
          email: otpTestUser.email,
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);

      const refreshedUser = await User.findById(otpTestUser._id);
      assert.equal(refreshedUser.otpAttempts, 0, 'otpAttempts must reset to 0 on resend');
      assert.ok(refreshedUser.otp, 'New OTP must be generated');
      assert.ok(refreshedUser.otpExpires, 'New OTP expiration must be generated');
    });

    it('should enforce IP rate limiting on repeated authentication calls', async function () {
      resetRateLimiter();

      // Trigger 26 rapid requests to /auth/login without bypass header
      let blockedResponse = null;
      for (let i = 0; i < 26; i++) {
        const res = await request(app)
          .post('/auth/login')
          .send({
            email: 'rate_limit_test@example.com',
            password: 'WrongPassword!',
          });

        if (res.status === 429) {
          blockedResponse = res;
          break;
        }
      }

      assert.ok(blockedResponse, 'Should have received HTTP 429 from loginLimiter');
      assert.equal(blockedResponse.status, 429);
      assert.match(blockedResponse.body.message, /Too many login attempts/i);
      assert.ok(blockedResponse.headers['retry-after'], 'Should include Retry-After header');
      assert.ok(blockedResponse.headers['ratelimit-limit'], 'Should include RateLimit-Limit header');

      resetRateLimiter();
    });

    it('should handle concurrent OTP verification attempts atomically without bypassing 5-attempt limit', async function () {
      // 1. Create a fresh test user with an active OTP
      const concurrentUserEmail = `concurrent_otp_${Date.now()}@example.com`;
      const concurrentUser = await User.create({
        name: 'Concurrent OTP User',
        email: concurrentUserEmail,
        password: testPassword,
        role: 'USER',
        otp: '998877',
        otpExpires: new Date(Date.now() + 10 * 60 * 1000),
        otpLastSent: new Date(),
        otpAttempts: 0,
        isEmailVerified: false,
        isVerified: false,
        isActive: true,
      });

      // 2. Fire 6 incorrect OTP verification requests concurrently via Promise.all
      const requests = [];
      for (let i = 1; i <= 6; i++) {
        requests.push(
          request(app)
            .post('/auth/verify-otp')
            .set('x-bypass-rate-limit', 'true')
            .send({
              email: concurrentUserEmail,
              otp: `00000${i}`,
            })
        );
      }

      const results = await Promise.all(requests);
      const statuses = results.map(r => r.status);

      // At least one request must have received HTTP 429 lockout
      assert.ok(statuses.includes(429), 'Concurrent wave must trigger HTTP 429 lockout');

      // Check database state: otp and otpExpires must be invalidated and otpAttempts >= 5
      const finalizedUser = await User.findById(concurrentUser._id);
      assert.equal(finalizedUser.otp, undefined, 'OTP must be cleared on lockout');
      assert.equal(finalizedUser.otpExpires, undefined, 'OTP expiry must be cleared on lockout');
      assert.ok(finalizedUser.otpAttempts >= 5, 'Total attempts must be at least 5');

      // Cleanup
      await User.findByIdAndDelete(concurrentUser._id);
    });

    it('should NEVER print OTPs to logs when NODE_ENV is production or missing', async function () {
      const originalEnv = process.env.NODE_ENV;
      const logs = [];
      const originalLog = console.log;

      try {
        console.log = (...args) => logs.push(args.join(' '));

        process.env.NODE_ENV = 'production';
        delete process.env.NODE_ENV;

        const prodEmail = `prod_test_${Date.now()}@example.com`;
        await request(app)
          .post('/auth/signup')
          .set('x-bypass-rate-limit', 'true')
          .send({
            name: 'Prod Test',
            email: prodEmail,
            password: 'ProdPassword123!',
          });

        await User.deleteOne({ email: prodEmail });

        const authLogFound = logs.some(l => l.includes('[AUTH]') || l.includes('Verification OTP'));
        assert.equal(authLogFound, false, 'No OTP must ever be logged when NODE_ENV is not development/test');

      } finally {
        console.log = originalLog;
        process.env.NODE_ENV = originalEnv;
      }
    });
  });

  // =========================================================================
  // 4. DEPLOYMENT HARDENING & RESILIENCE TESTS (Phase 5)
  // =========================================================================
  describe('4. Deployment Hardening & Error Handling Controls', function () {
    it('should reject requests with payloads exceeding 1MB with 413 Payload Too Large', async function () {
      // Create a payload larger than 1MB (e.g. 1.2MB of repeated text)
      const oversizedData = 'A'.repeat(1.2 * 1024 * 1024);

      const res = await request(app)
        .post('/auth/login')
        .set('Content-Type', 'application/json')
        .set('x-bypass-rate-limit', 'true')
        .send(JSON.stringify({ email: 'test@example.com', password: oversizedData }));

      assert.equal(res.status, 413);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Request payload too large/i);
    });

    it('should return standardized JSON response for unknown routes (404 catch-all)', async function () {
      const res = await request(app).get('/api/v1/non-existent-endpoint-test');

      assert.equal(res.status, 404);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /Route not found/i);
    });

    it('should not allow rate limit bypass by spoofing X-Forwarded-For header', async function () {
      resetRateLimiter();

      let blockedResponse = null;
      // Send 26 requests from the same connection, spoofing different X-Forwarded-For headers
      for (let i = 1; i <= 26; i++) {
        const res = await request(app)
          .post('/auth/login')
          .set('X-Forwarded-For', `192.168.1.${i}`) // Spoofed header
          .send({
            email: 'spoof_test@example.com',
            password: 'WrongPassword!',
          });

        if (res.status === 429) {
          blockedResponse = res;
          break;
        }
      }

      assert.ok(blockedResponse, 'Rate limiter must not be bypassed by spoofing X-Forwarded-For header');
      assert.equal(blockedResponse.status, 429);
      assert.match(blockedResponse.body.message, /Too many login attempts/i);

      resetRateLimiter();
    });

    it('should return correct CORS headers for allowed origins', async function () {
      const allowedOrigin = 'https://advisory-frontend-eyrc.onrender.com';
      const res = await request(app)
        .get('/api/v1/health')
        .set('Origin', allowedOrigin);

      assert.equal(res.status, 200);
      assert.equal(res.headers['access-control-allow-origin'], allowedOrigin);
      assert.equal(res.headers['access-control-allow-credentials'], 'true');
    });
  });
});

