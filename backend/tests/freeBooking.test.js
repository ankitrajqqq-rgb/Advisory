import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../index.js';
import connectDB from '../config/db.js';
import User from '../models/user.model.js';
import ExpertProfile from '../models/ExpertProfile.models.js';
import Category from '../models/Category.models.js';
import Service from '../models/Service.models.js';
import Booking from '../models/Booking.models.js';
import Payment from '../models/Payment.models.js';
import Notification from '../models/Notification.models.js';

describe('Free Consultation Flow & Security Tests', function () {
  this.timeout(30000);

  const timestamp = Date.now();
  const clientEmail = `client_free_${timestamp}@example.com`;
  const expertEmail = `expert_free_${timestamp}@example.com`;
  const testPassword = 'Password123!';

  let clientUser;
  let expertUser;
  let expertProfile;
  let testCategory;
  let freeService;
  let paidService;
  let clientToken;
  let expertToken;

  const validFutureDate = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
  const pastDate = new Date(Date.now() - 48 * 3600 * 1000).toISOString();

  before(async function () {
    await connectDB();

    // 1. Create client
    clientUser = await User.create({
      name: 'Client Free Tester',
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

    // 2. Create expert
    expertUser = await User.create({
      name: 'Expert Free Tester',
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

    expertProfile = await ExpertProfile.create({
      userId: expertUser._id,
      headline: 'Free Consultation Specialist',
      bio: 'Offering introductory free advisory sessions.',
      qualification: 'M.S. in Advisory',
      experienceYears: 6,
      verificationStatus: 'VERIFIED',
      isVerified: true,
      rating: 5.0,
      totalReviews: 12
    });

    testCategory = await Category.create({
      name: `Free Advisory Test ${timestamp}`,
      slug: `free-advisory-${timestamp}`,
      description: 'Category for free consultation tests',
      status: 'ACTIVE'
    });

    // 3. Create a free service (price = 0)
    freeService = await Service.create({
      expertId: expertProfile._id,
      categoryId: testCategory._id,
      title: 'Free 30-min Introductory Advisory',
      description: 'Complimentary consultation for testing free booking flow.',
      duration: 30,
      price: 0,
      consultationType: 'VIDEO',
      status: 'ACTIVE'
    });

    // 4. Create a paid service (price = 999)
    paidService = await Service.create({
      expertId: expertProfile._id,
      categoryId: testCategory._id,
      title: 'Paid 45-min Deep Dive Strategy',
      description: 'Standard paid consultation.',
      duration: 45,
      price: 999,
      consultationType: 'VIDEO',
      status: 'ACTIVE'
    });
  });

  after(async function () {
    // Clean up test data
    if (clientUser) await User.findByIdAndDelete(clientUser._id);
    if (expertUser) await User.findByIdAndDelete(expertUser._id);
    if (expertProfile) await ExpertProfile.findByIdAndDelete(expertProfile._id);
    if (testCategory) await Category.findByIdAndDelete(testCategory._id);
    if (freeService) await Service.findByIdAndDelete(freeService._id);
    if (paidService) await Service.findByIdAndDelete(paidService._id);
    await Booking.deleteMany({ userId: clientUser?._id });
    await Notification.deleteMany({ userId: { $in: [clientUser?._id, expertUser?._id] } });
  });

  describe('1. Free Booking Creation on /payments/book-free', function () {
    let createdFreeBookingId;

    it('should successfully book a free consultation (amount: 0, paymentStatus: FREE, bookingStatus: CONFIRMED)', async function () {
      const res = await request(app)
        .post('/payments/book-free')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          serviceId: freeService._id.toString(),
          scheduledAt: validFutureDate
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.ok(res.body.booking, 'Response should contain booking object');
      assert.equal(res.body.booking.amount, 0);
      assert.equal(res.body.booking.paymentStatus, 'FREE');
      assert.equal(res.body.booking.bookingStatus, 'CONFIRMED');

      createdFreeBookingId = res.body.booking.id;

      // Verify in DB
      const dbBooking = await Booking.findById(createdFreeBookingId);
      assert.ok(dbBooking, 'Booking record must exist in DB');
      assert.equal(dbBooking.amount, 0);
      assert.equal(dbBooking.paymentStatus, 'FREE');
      assert.equal(dbBooking.bookingStatus, 'CONFIRMED');
    });

    it('should NOT create any Razorpay order or Payment record for free booking', async function () {
      const paymentCount = await Payment.countDocuments({ bookingId: createdFreeBookingId });
      assert.equal(paymentCount, 0, 'No payment record should be created for free bookings');
    });

    it('should dispatch notifications to both client and expert upon free booking', async function () {
      const clientNotif = await Notification.findOne({
        userId: clientUser._id,
        bookingId: createdFreeBookingId,
        type: 'BOOKING'
      });
      assert.ok(clientNotif, 'Client should receive free consultation confirmed notification');
      assert.equal(clientNotif.title, 'Free Consultation Confirmed');

      const expertNotif = await Notification.findOne({
        userId: expertUser._id,
        bookingId: createdFreeBookingId,
        type: 'BOOKING'
      });
      assert.ok(expertNotif, 'Expert should receive new free consultation notification');
      assert.equal(expertNotif.title, 'New Free Consultation Booked');
    });
  });

  describe('2. Backend Price Validation & Security Protections', function () {
    it('should REJECT free booking endpoint when invoked for a PAID service (anti-manipulation)', async function () {
      const res = await request(app)
        .post('/payments/book-free')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          serviceId: paidService._id.toString(),
          scheduledAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString()
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /requires payment/i);
    });

    it('should REJECT order creation on /payments/create-order for a FREE service', async function () {
      const res = await request(app)
        .post('/payments/create-order')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          serviceId: freeService._id.toString(),
          scheduledAt: new Date(Date.now() + 96 * 3600 * 1000).toISOString()
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /free consultation/i);
    });

    it('should REJECT free booking if scheduledAt is in the past', async function () {
      const res = await request(app)
        .post('/payments/book-free')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          serviceId: freeService._id.toString(),
          scheduledAt: pastDate
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /past/i);
    });

    it('should REJECT duplicate free booking on an already confirmed slot (slot conflict prevention)', async function () {
      const res = await request(app)
        .post('/payments/book-free')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          serviceId: freeService._id.toString(),
          scheduledAt: validFutureDate // Already booked above
        });

      assert.equal(res.status, 409);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /already booked/i);
    });
  });

  describe('3. Public Demo Account Interface Removal (Security)', function () {
    it('should return 404 for GET /auth/demo-experts confirming endpoint is removed', async function () {
      const res = await request(app).get('/auth/demo-experts');
      assert.equal(res.status, 404);
    });
  });

  describe('4. Dashboard Inclusion for Free Consultations', function () {
    it('getUserBookings should include free bookings (paymentStatus: FREE)', async function () {
      const res = await request(app)
        .get('/bookings/my-bookings')
        .set('Authorization', `Bearer ${clientToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(Array.isArray(res.body.data));
      const hasFreeBooking = res.body.data.some((b) => b.paymentStatus === 'FREE');
      assert.ok(hasFreeBooking, 'User bookings list must include free consultations');
    });

    it('getExpertDashboard should include free bookings in total count and session list', async function () {
      const res = await request(app)
        .get('/expert-dashboard')
        .set('Authorization', `Bearer ${expertToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(res.body.data.stats.totalBookings >= 1, 'Expert stats should reflect the free booking');
      const hasFreeBooking = res.body.data.bookings.some((b) => b.paymentStatus === 'FREE');
      assert.ok(hasFreeBooking, 'Expert bookings list must include free consultations');
    });
  });
});
