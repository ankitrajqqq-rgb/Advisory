import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import 'dotenv/config';
import Razorpay from 'razorpay';
import Service from '../models/Service.models.js';
import Booking from '../models/Booking.models.js';
import Payment from '../models/Payment.models.js';
import Notification from '../models/Notification.models.js';
import { createRazorpayOrder, verifyRazorpayPayment, getUserPayments } from '../controllers/paymentController.js';
import { getTransactions } from '../controllers/adminController.js';

describe('Razorpay Migration Isolated Unit & Security Tests (Zero-External)', function () {
  const originalEnvKeyId = process.env.RAZORPAY_KEY_ID;
  const originalEnvKeySecret = process.env.RAZORPAY_KEY_SECRET;

  const validUserId = '507f1f77bcf86cd799439011';
  const validExpertId = '507f1f77bcf86cd799439022';
  const validServiceId = '507f1f77bcf86cd799439033';
  const validBookingId = '507f1f77bcf86cd799439044';

  const dummyRazorpay = new Razorpay({ key_id: 'rzp_test_mock', key_secret: 'mock_secret' });
  const razorpayApiProto = Object.getPrototypeOf(dummyRazorpay.api);
  const originalApiPost = razorpayApiProto.post;

  afterEach(() => {
    process.env.RAZORPAY_KEY_ID = originalEnvKeyId;
    process.env.RAZORPAY_KEY_SECRET = originalEnvKeySecret;
    razorpayApiProto.post = originalApiPost;
  });

  const createMockRes = () => {
    const res = {
      statusCode: null,
      data: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.data = payload;
        return this;
      },
    };
    return res;
  };

  describe('1. Environment Configuration & SDK Guards', function () {
    it('should have RAZORPAY_KEY_ID configured with valid test/live prefix', function () {
      assert.ok(process.env.RAZORPAY_KEY_ID, 'RAZORPAY_KEY_ID must be defined');
      assert.ok(
        process.env.RAZORPAY_KEY_ID.startsWith('rzp_test_') || process.env.RAZORPAY_KEY_ID.startsWith('rzp_live_'),
        'RAZORPAY_KEY_ID must begin with rzp_test_ or rzp_live_'
      );
    });

    it('should have non-empty RAZORPAY_KEY_SECRET configured', function () {
      assert.ok(process.env.RAZORPAY_KEY_SECRET, 'RAZORPAY_KEY_SECRET must be defined');
      assert.ok(process.env.RAZORPAY_KEY_SECRET.trim().length > 0, 'RAZORPAY_KEY_SECRET must not be empty');
    });

    it('should reject order creation safely when RAZORPAY_KEY_ID is missing', async function () {
      delete process.env.RAZORPAY_KEY_ID;
      const req = { user: { id: validUserId }, body: { serviceId: validServiceId, scheduledAt: new Date() } };
      const res = createMockRes();

      await createRazorpayOrder(req, res);

      assert.equal(res.statusCode, 500);
      assert.equal(res.data.success, false);
      assert.match(res.data.message, /Payment service configuration error/i);
    });

    it('should reject order creation safely when RAZORPAY_KEY_SECRET is missing', async function () {
      delete process.env.RAZORPAY_KEY_SECRET;
      const req = { user: { id: validUserId }, body: { serviceId: validServiceId, scheduledAt: new Date() } };
      const res = createMockRes();

      await createRazorpayOrder(req, res);

      assert.equal(res.statusCode, 500);
      assert.equal(res.data.success, false);
      assert.match(res.data.message, /Payment service configuration error/i);
    });

    it('should reject payment verification safely when RAZORPAY_KEY_SECRET is missing', async function () {
      delete process.env.RAZORPAY_KEY_SECRET;
      const req = {
        body: {
          razorpay_order_id: 'order_1',
          razorpay_payment_id: 'pay_1',
          razorpay_signature: 'sig_1',
          bookingId: validBookingId,
        },
      };
      const res = createMockRes();

      await verifyRazorpayPayment(req, res);

      assert.equal(res.statusCode, 500);
      assert.equal(res.data.success, false);
      assert.match(res.data.message, /Payment service configuration error/i);
    });
  });

  describe('2. Order Creation Logic, Amount, Currency & Compensation', function () {
    let origServiceFindById;
    let origBookingSave;
    let origBookingDelete;
    let origPaymentSave;

    beforeEach(() => {
      origServiceFindById = Service.findById;
      origBookingSave = Booking.prototype.save;
      origBookingDelete = Booking.findByIdAndDelete;
      origPaymentSave = Payment.prototype.save;
    });

    afterEach(() => {
      Service.findById = origServiceFindById;
      Booking.prototype.save = origBookingSave;
      Booking.findByIdAndDelete = origBookingDelete;
      Payment.prototype.save = origPaymentSave;
    });

    it('should create Razorpay order with exact price in paise, INR, receipt, payment_capture=1, and return keyId', async function () {
      const mockService = {
        _id: validServiceId,
        price: 1500,
        status: 'ACTIVE',
        expertId: { _id: validExpertId },
      };

      Service.findById = () => ({
        populate: () => Promise.resolve(mockService),
      });

      let bookingSaved = false;
      Booking.prototype.save = function () {
        this._id = validBookingId;
        bookingSaved = true;
        return Promise.resolve(this);
      };

      let paymentSaved = false;
      Payment.prototype.save = function () {
        paymentSaved = true;
        return Promise.resolve(this);
      };

      let capturedPayload = null;
      razorpayApiProto.post = function (options) {
        capturedPayload = options.data;
        return Promise.resolve({
          id: 'order_mock_test123',
          amount: options.data.amount,
          currency: options.data.currency,
          receipt: options.data.receipt,
        });
      };

      const req = {
        user: { id: validUserId },
        body: { serviceId: validServiceId, scheduledAt: new Date().toISOString() },
      };
      const res = createMockRes();

      await createRazorpayOrder(req, res);

      assert.equal(res.statusCode, 200);
      assert.equal(res.data.success, true);
      assert.equal(res.data.orderId, 'order_mock_test123');
      assert.equal(res.data.amount, 150000); // 1500 * 100 paise
      assert.equal(res.data.currency, 'INR');
      assert.equal(res.data.bookingId.toString(), validBookingId);
      assert.equal(res.data.keyId, process.env.RAZORPAY_KEY_ID);

      // Verify captured options sent to Razorpay API
      assert.equal(capturedPayload.amount, 150000);
      assert.equal(capturedPayload.currency, 'INR');
      assert.equal(capturedPayload.receipt, `receipt_booking_${validBookingId}`);
      assert.equal(capturedPayload.payment_capture, 1);
      assert.ok(bookingSaved, 'Booking should be saved');
      assert.ok(paymentSaved, 'Payment record should be saved');
    });

    it('should delete pending booking if Razorpay order creation throws an error (compensation rollback)', async function () {
      const mockService = {
        _id: validServiceId,
        price: 500,
        status: 'ACTIVE',
        expertId: { _id: validExpertId },
      };

      Service.findById = () => ({
        populate: () => Promise.resolve(mockService),
      });

      Booking.prototype.save = function () {
        this._id = validBookingId;
        return Promise.resolve(this);
      };

      let deletedBookingId = null;
      Booking.findByIdAndDelete = function (id) {
        deletedBookingId = id.toString();
        return Promise.resolve({ _id: id });
      };

      razorpayApiProto.post = function () {
        return Promise.reject(new Error('Simulated network error during order creation'));
      };

      const req = {
        user: { id: validUserId },
        body: { serviceId: validServiceId, scheduledAt: new Date().toISOString() },
      };
      const res = createMockRes();

      await createRazorpayOrder(req, res);

      assert.equal(res.statusCode, 500);
      assert.equal(res.data.success, false);
      assert.equal(deletedBookingId, validBookingId, 'Orphaned booking must be cleaned up on order failure');
    });
  });

  describe('3. Cryptographic Signature Verification & Security Constraints', function () {
    let origBookingFindById;
    let origBookingFindOneAndUpdate;
    let origPaymentFindOne;
    let origPaymentFindOneAndUpdate;
    let origNotificationFindOneAndUpdate;

    const testOrderId = 'order_mock_999';
    const testPaymentId = 'pay_mock_888';

    const getValidSignature = (orderId, paymentId) => {
      return crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');
    };

    beforeEach(() => {
      origBookingFindById = Booking.findById;
      origBookingFindOneAndUpdate = Booking.findOneAndUpdate;
      origPaymentFindOne = Payment.findOne;
      origPaymentFindOneAndUpdate = Payment.findOneAndUpdate;
      origNotificationFindOneAndUpdate = Notification.findOneAndUpdate;
    });

    afterEach(() => {
      Booking.findById = origBookingFindById;
      Booking.findOneAndUpdate = origBookingFindOneAndUpdate;
      Payment.findOne = origPaymentFindOne;
      Payment.findOneAndUpdate = origPaymentFindOneAndUpdate;
      Notification.findOneAndUpdate = origNotificationFindOneAndUpdate;
    });

    it('should reject verification when required parameters are missing', async function () {
      const req = {
        user: { id: validUserId },
        body: {
          razorpay_order_id: testOrderId,
          // Missing payment_id, signature, bookingId
        },
      };
      const res = createMockRes();

      await verifyRazorpayPayment(req, res);

      assert.equal(res.statusCode, 400);
      assert.equal(res.data.success, false);
      assert.match(res.data.message, /Missing required payment verification parameters/i);
    });

    it('should reject forged/tampered signature with 400', async function () {
      const validSig = getValidSignature(testOrderId, testPaymentId);
      const forgedSig = validSig.slice(0, -1) + (validSig.endsWith('a') ? 'b' : 'a');

      const req = {
        user: { id: validUserId },
        body: {
          razorpay_order_id: testOrderId,
          razorpay_payment_id: testPaymentId,
          razorpay_signature: forgedSig,
          bookingId: validBookingId,
        },
      };
      const res = createMockRes();

      await verifyRazorpayPayment(req, res);

      assert.equal(res.statusCode, 400);
      assert.equal(res.data.success, false);
      assert.match(res.data.message, /Invalid payment signature/i);
    });

    it('should safely reject truncated signature without RangeError crash', async function () {
      const req = {
        user: { id: validUserId },
        body: {
          razorpay_order_id: testOrderId,
          razorpay_payment_id: testPaymentId,
          razorpay_signature: 'invalid_short',
          bookingId: validBookingId,
        },
      };
      const res = createMockRes();

      await verifyRazorpayPayment(req, res);

      assert.equal(res.statusCode, 400);
      assert.equal(res.data.success, false);
      assert.match(res.data.message, /Invalid payment signature/i);
    });

    it('should reject verification if booking is owned by another user (IDOR protection)', async function () {
      const validSig = getValidSignature(testOrderId, testPaymentId);

      const mockBooking = {
        _id: validBookingId,
        userId: '507f1f77bcf86cd799439099', // Different user
        paymentStatus: 'PENDING',
        bookingStatus: 'PENDING',
      };

      Booking.findById = () => ({
        populate: () => Promise.resolve(mockBooking),
      });

      const req = {
        user: { id: validUserId },
        body: {
          razorpay_order_id: testOrderId,
          razorpay_payment_id: testPaymentId,
          razorpay_signature: validSig,
          bookingId: validBookingId,
        },
      };
      const res = createMockRes();

      await verifyRazorpayPayment(req, res);

      assert.equal(res.statusCode, 403);
      assert.equal(res.data.success, false);
      assert.match(res.data.message, /Access denied/i);
    });

    it('should reject verification if booking is already PAID (replay attack protection)', async function () {
      const validSig = getValidSignature(testOrderId, testPaymentId);

      const mockBooking = {
        _id: validBookingId,
        userId: validUserId,
        paymentStatus: 'PAID', // Already confirmed
        bookingStatus: 'CONFIRMED',
      };

      Booking.findById = () => ({
        populate: () => Promise.resolve(mockBooking),
      });

      const req = {
        user: { id: validUserId },
        body: {
          razorpay_order_id: testOrderId,
          razorpay_payment_id: testPaymentId,
          razorpay_signature: validSig,
          bookingId: validBookingId,
        },
      };
      const res = createMockRes();

      await verifyRazorpayPayment(req, res);

      assert.equal(res.statusCode, 400);
      assert.equal(res.data.success, false);
      assert.match(res.data.message, /already been paid and confirmed/i);
    });

    it('should successfully verify payment, update booking and payment atomically, and return confirmed booking', async function () {
      const validSig = getValidSignature(testOrderId, testPaymentId);

      const mockBooking = {
        _id: validBookingId,
        userId: validUserId,
        paymentStatus: 'PENDING',
        bookingStatus: 'PENDING',
        amount: 2000,
        scheduledAt: new Date(),
        serviceId: { title: 'Legal Consultation' },
        expertId: { headline: 'Senior Advocate', userId: '507f1f77bcf86cd799439088' },
      };

      Booking.findById = () => ({
        populate: () => Promise.resolve(mockBooking),
      });

      const mockPayment = {
        _id: '507f1f77bcf86cd799439077',
        razorpayOrderId: testOrderId,
        bookingId: validBookingId,
        userId: validUserId,
        paymentStatus: 'PENDING',
      };

      Payment.findOne = () => Promise.resolve(mockPayment);

      const updatedBooking = {
        ...mockBooking,
        paymentStatus: 'PAID',
        bookingStatus: 'CONFIRMED',
      };

      Booking.findOneAndUpdate = () => ({
        populate: () => Promise.resolve(updatedBooking),
      });

      Payment.findOneAndUpdate = () =>
        Promise.resolve({
          ...mockPayment,
          paymentStatus: 'SUCCESS',
          razorpayPaymentId: testPaymentId,
          razorpaySignature: validSig,
        });

      Notification.findOneAndUpdate = () => Promise.resolve({});

      const req = {
        user: { id: validUserId },
        body: {
          razorpay_order_id: testOrderId,
          razorpay_payment_id: testPaymentId,
          razorpay_signature: validSig,
          bookingId: validBookingId,
        },
      };
      const res = createMockRes();

      await verifyRazorpayPayment(req, res);

      assert.equal(res.statusCode, 200);
      assert.equal(res.data.success, true);
      assert.equal(res.data.booking.paymentStatus, 'PAID');
      assert.equal(res.data.booking.bookingStatus, 'CONFIRMED');
      assert.equal(res.data.booking.serviceTitle, 'Legal Consultation');
    });
  });

  describe('4. Historical Payment Records Compatibility', function () {
    it('Payment model schema contains all required Razorpay fields', function () {
      const paths = Payment.schema.paths;
      assert.ok(paths.razorpayOrderId, 'razorpayOrderId must be present');
      assert.ok(paths.razorpayPaymentId, 'razorpayPaymentId must be present');
      assert.ok(paths.razorpaySignature, 'razorpaySignature must be present');
      assert.ok(paths.amount, 'amount must be present');
      assert.ok(paths.currency, 'currency must be present');
      assert.ok(paths.paymentStatus, 'paymentStatus must be present');
      assert.ok(paths.bookingId, 'bookingId must be present');
      assert.ok(paths.userId, 'userId must be present');
    });

    it('Booking model schema contains paymentStatus enum with PENDING, PAID, REFUNDED', function () {
      const paymentStatusEnum = Booking.schema.paths.paymentStatus.enumValues;
      assert.deepEqual(paymentStatusEnum, ['PENDING', 'PAID', 'REFUNDED', 'FREE']);
    });

    it('getUserPayments formats historical payment records correctly', async function () {
      const mockPayments = [
        {
          _id: 'pay_hist_1',
          razorpayOrderId: 'order_old_1',
          razorpayPaymentId: 'pay_old_1',
          amount: 1200,
          currency: 'INR',
          paymentStatus: 'SUCCESS',
          createdAt: new Date(),
          bookingId: {
            _id: validBookingId,
            bookingStatus: 'CONFIRMED',
            scheduledAt: new Date(),
            serviceId: { title: 'Career Strategy', price: 1200 },
            expertId: { headline: 'Tech Lead' },
          },
        },
      ];

      const origPaymentFind = Payment.find;
      const origPaymentCount = Payment.countDocuments;

      Payment.find = () => ({
        populate: () => ({
          populate: () => ({
            sort: () => ({
              skip: () => ({
                limit: () => Promise.resolve(mockPayments),
              }),
            }),
          }),
        }),
      });

      Payment.countDocuments = () => Promise.resolve(1);

      const req = { user: { id: validUserId }, query: { page: '1', limit: '10' } };
      const res = createMockRes();

      await getUserPayments(req, res);

      Payment.find = origPaymentFind;
      Payment.countDocuments = origPaymentCount;

      assert.equal(res.statusCode, 200);
      assert.equal(res.data.success, true);
      assert.equal(res.data.data.length, 1);
      assert.equal(res.data.data[0].transactionId, 'pay_old_1');
      assert.equal(res.data.data[0].amount, 1200);
      assert.equal(res.data.data[0].status, 'SUCCESS');
      assert.equal(res.data.data[0].serviceName, 'Career Strategy');
    });

    it('getTransactions formats admin transactions correctly with aggregated total revenue', async function () {
      const mockTxns = [
        {
          _id: 'pay_1',
          amount: 1500,
          paymentStatus: 'SUCCESS',
          userId: { name: 'Alice', email: 'alice@example.com' },
          bookingId: { _id: validBookingId },
          createdAt: new Date(),
        },
        {
          _id: 'pay_2',
          amount: 2500,
          paymentStatus: 'SUCCESS',
          userId: { name: 'Bob', email: 'bob@example.com' },
          bookingId: { _id: validBookingId },
          createdAt: new Date(),
        },
      ];

      const origPaymentFind = Payment.find;

      Payment.find = () => ({
        populate: () => ({
          populate: () => ({
            sort: () => ({
              limit: () => Promise.resolve(mockTxns),
            }),
          }),
        }),
      });

      const req = { user: { id: validUserId, role: 'ADMIN' } };
      const res = createMockRes();

      await getTransactions(req, res);

      Payment.find = origPaymentFind;

      assert.equal(res.statusCode, 200);
      assert.equal(res.data.success, true);
      assert.equal(res.data.count, 2);
      assert.equal(res.data.totalAmount, 4000); // 1500 + 2500
      assert.equal(res.data.data.length, 2);
    });
  });
});
