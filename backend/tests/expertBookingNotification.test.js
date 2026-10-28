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

describe('Expert Booking Notification Recipient & Retrieval Tests', function () {
  this.timeout(25000);

  const timestamp = Date.now();
  const clientEmail = `client_notif_${timestamp}@example.com`;
  const expertEmail = `expert_notif_${timestamp}@example.com`;
  const testPassword = 'Password123!';

  let clientUser;
  let expertUser;
  let expertProfile;
  let testCategory;
  let testService;
  let testBooking;
  let clientToken;
  let expertToken;

  const razorpayOrderId = `order_test_${timestamp}`;
  const razorpayPaymentId = `pay_test_${timestamp}`;

  before(async function () {
    await connectDB();

    // 1. Create client user
    clientUser = await User.create({
      name: 'Client Notification Tester',
      email: clientEmail,
      password: testPassword,
      role: 'USER',
      isEmailVerified: true,
      isVerified: true,
      isActive: true,
    });

    clientToken = jwt.sign(
      { id: clientUser._id, role: clientUser.role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    // 2. Create expert user
    expertUser = await User.create({
      name: 'Expert Notification Tester',
      email: expertEmail,
      password: testPassword,
      role: 'EXPERT',
      isEmailVerified: true,
      isVerified: true,
      isActive: true,
    });

    expertToken = jwt.sign(
      { id: expertUser._id, role: expertUser.role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    // 3. Create expert profile linked to expertUser._id
    expertProfile = await ExpertProfile.create({
      userId: expertUser._id,
      headline: 'Senior Strategy Consultant',
      bio: 'Expert advisor for high-growth tech companies.',
      qualification: 'MBA Strategy',
      experienceYears: 10,
      languages: ['English'],
      expertise: ['Strategy', 'Leadership'],
      isVerified: true,
      verificationStatus: 'VERIFIED',
    });

    // 4. Create category
    testCategory = await Category.create({
      name: `Consulting_${timestamp}`,
      slug: `consulting-${timestamp}`,
      description: 'Strategic consulting services',
      status: 'ACTIVE',
    });

    // 5. Create service linked to expertProfile._id and testCategory._id
    testService = await Service.create({
      expertId: expertProfile._id,
      categoryId: testCategory._id,
      title: '1-on-1 Strategy Session',
      description: 'In-depth strategic consultation session.',
      price: 1500,
      duration: 60,
      consultationType: 'VIDEO',
      status: 'ACTIVE',
    });

    // 6. Create pending booking
    testBooking = await Booking.create({
      userId: clientUser._id,
      expertId: expertProfile._id,
      serviceId: testService._id,
      scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      amount: testService.price,
      paymentStatus: 'PENDING',
      bookingStatus: 'PENDING',
    });

    // 7. Create pending payment record
    await Payment.create({
      userId: clientUser._id,
      bookingId: testBooking._id,
      razorpayOrderId,
      amount: testService.price,
      paymentStatus: 'PENDING',
    });
  });

  after(async function () {
    // Clean up created resources
    if (testBooking) {
      await Notification.deleteMany({ bookingId: testBooking._id });
      await Payment.deleteMany({ bookingId: testBooking._id });
      await Booking.findByIdAndDelete(testBooking._id);
    }
    if (testService) await Service.findByIdAndDelete(testService._id);
    if (testCategory) await Category.findByIdAndDelete(testCategory._id);
    if (expertProfile) await ExpertProfile.findByIdAndDelete(expertProfile._id);
    if (clientUser) await User.findByIdAndDelete(clientUser._id);
    if (expertUser) await User.findByIdAndDelete(expertUser._id);
  });

  it('should verify payment, confirm booking, and create notifications with correct recipients', async function () {
    // Compute valid Razorpay HMAC signature
    const body = `${razorpayOrderId}|${razorpayPaymentId}`;
    const razorpaySignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest('hex');

    const res = await request(app)
      .post('/payments/verify-payment')
      .set('Authorization', `Bearer ${clientToken}`)
      .send({
        razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: razorpayPaymentId,
        razorpay_signature: razorpaySignature,
        bookingId: testBooking._id.toString(),
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.booking.bookingStatus, 'CONFIRMED');
    assert.equal(res.body.booking.paymentStatus, 'PAID');

    // Verify notifications created in database
    const notifications = await Notification.find({ bookingId: testBooking._id });
    assert.equal(notifications.length, 2, 'Should create exactly 2 notifications (client and expert)');

    const clientNotif = notifications.find((n) => n.type === 'PAYMENT');
    const expertNotif = notifications.find((n) => n.type === 'BOOKING');

    assert.ok(clientNotif, 'Client payment notification should exist');
    assert.equal(
      clientNotif.userId.toString(),
      clientUser._id.toString(),
      'Client notification recipient must be client User ID'
    );

    assert.ok(expertNotif, 'Expert booking notification must exist');

    // CRITICAL FIX ASSERTION:
    // Expert notification MUST be addressed to the Expert User ID, NOT the ExpertProfile ID
    assert.equal(
      expertNotif.userId.toString(),
      expertUser._id.toString(),
      'Expert notification recipient MUST be expert User ID'
    );
    assert.notEqual(
      expertNotif.userId.toString(),
      expertProfile._id.toString(),
      'Expert notification recipient must NOT be the ExpertProfile ID'
    );
    assert.match(expertNotif.title, /New Booking Received/i);
  });

  it('should allow expert to retrieve the booking notification via GET /notifications', async function () {
    const res = await request(app)
      .get('/notifications')
      .set('Authorization', `Bearer ${expertToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));

    const bookingNotif = res.body.data.find(
      (n) => n.bookingId && n.bookingId.toString() === testBooking._id.toString()
    );

    assert.ok(
      bookingNotif,
      'Expert must be able to retrieve the booking notification from their notification list'
    );
    assert.equal(bookingNotif.type, 'BOOKING');
    assert.equal(bookingNotif.title, 'New Booking Received');
    assert.equal(bookingNotif.isRead, false);
  });

  it('should ensure client notification list does not include expert notification', async function () {
    const res = await request(app)
      .get('/notifications')
      .set('Authorization', `Bearer ${clientToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);

    const bookingNotifs = res.body.data.filter(
      (n) => n.bookingId && n.bookingId.toString() === testBooking._id.toString()
    );

    // Client should only see their PAYMENT notification, not the expert's BOOKING notification
    assert.equal(bookingNotifs.length, 1);
    assert.equal(bookingNotifs[0].type, 'PAYMENT');
  });
});
