import Razorpay from 'razorpay';
import crypto from 'crypto';
import Booking from '../models/Booking.models.js';
import Service from '../models/Service.models.js';
import Payment from '../models/Payment.models.js';
import Notification from '../models/Notification.models.js';
import ExpertProfile from '../models/ExpertProfile.models.js';

const getRazorpayInstance = () => {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
};

export const createRazorpayOrder = async (req, res) => {
  try {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      console.error("Razorpay credentials are not configured in environment variables");
      return res.status(500).json({ success: false, message: "Payment service configuration error" });
    }

    const razorpay = getRazorpayInstance();
    const userId = req.user.id;
    const { serviceId, scheduledAt } = req.body;

    if (!scheduledAt) {
      return res.status(400).json({ success: false, message: "Booking date and time (scheduledAt) is required" });
    }

    const scheduledDate = new Date(scheduledAt);
    if (isNaN(scheduledDate.getTime())) {
      return res.status(400).json({ success: false, message: "Invalid date format for scheduledAt" });
    }

    if (scheduledDate.getTime() < Date.now() - 60 * 1000) {
      return res.status(400).json({ success: false, message: "Cannot book an appointment in the past" });
    }

    const service = await Service.findById(serviceId).populate('expertId');
    if (!service || service.status !== 'ACTIVE') {
      return res.status(404).json({ success: false, message: "Service not found or inactive" });
    }

    // Backend price check: free consultations must not trigger payment checkout
    if (service.price === 0) {
      return res.status(400).json({
        success: false,
        message: "This is a free consultation. Please book directly without payment."
      });
    }

    // Prevent duplicate bookings for the same unavailable slot
    const existingConflict = await Booking.findOne({
      expertId: service.expertId._id,
      scheduledAt: scheduledDate,
      $or: [
        { bookingStatus: 'CONFIRMED' },
        { paymentStatus: { $in: ['PAID', 'FREE'] } }
      ]
    });

    if (existingConflict) {
      return res.status(409).json({
        success: false,
        message: "This appointment slot is already booked. Please select another date or time."
      });
    }

    const booking = new Booking({
      userId,
      expertId: service.expertId._id,
      serviceId,
      scheduledAt: scheduledDate,
      amount: service.price,
      paymentStatus: 'PENDING',
      bookingStatus: 'PENDING'
    });
    await booking.save();

    const options = {
      amount: service.price * 100,
      currency: "INR",
      receipt: `receipt_booking_${booking._id}`,
      payment_capture: 1,
    };

    let order;
    try {
      order = await razorpay.orders.create(options);
    } catch (orderError) {
      await Booking.findByIdAndDelete(booking._id);
      throw orderError;
    }

    const payment = new Payment({
      userId,
      bookingId: booking._id,
      razorpayOrderId: order.id,
      amount: service.price,
      paymentStatus: 'PENDING'
    });
    await payment.save();

    return res.status(200).json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      bookingId: booking._id,
      keyId: process.env.RAZORPAY_KEY_ID
    });

  } catch (error) {
    console.error("Razorpay Order Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const bookFreeService = async (req, res) => {
  try {
    const userId = req.user.id;
    const { serviceId, scheduledAt } = req.body;

    if (!scheduledAt) {
      return res.status(400).json({ success: false, message: "Booking date and time (scheduledAt) is required" });
    }

    const scheduledDate = new Date(scheduledAt);
    if (isNaN(scheduledDate.getTime())) {
      return res.status(400).json({ success: false, message: "Invalid date format for scheduledAt" });
    }

    if (scheduledDate.getTime() < Date.now() - 60 * 1000) {
      return res.status(400).json({ success: false, message: "Cannot book an appointment in the past" });
    }

    const service = await Service.findById(serviceId).populate({
      path: 'expertId',
      populate: { path: 'userId', select: 'name email' }
    });
    if (!service || service.status !== 'ACTIVE') {
      return res.status(404).json({ success: false, message: "Service not found or inactive" });
    }

    // Backend price validation: do not trust frontend prices
    if (service.price > 0) {
      return res.status(400).json({
        success: false,
        message: "This service requires payment. Please use the standard checkout."
      });
    }

    // Prevent duplicate bookings for the same unavailable slot
    const existingConflict = await Booking.findOne({
      expertId: service.expertId._id,
      scheduledAt: scheduledDate,
      $or: [
        { bookingStatus: 'CONFIRMED' },
        { paymentStatus: { $in: ['PAID', 'FREE'] } }
      ]
    });

    if (existingConflict) {
      return res.status(409).json({
        success: false,
        message: "This appointment slot is already booked. Please select another date or time."
      });
    }

    // Free consultations create a confirmed booking with amount: 0 and paymentStatus: 'FREE'
    const booking = new Booking({
      userId,
      expertId: service.expertId._id,
      serviceId,
      scheduledAt: scheduledDate,
      amount: 0,
      paymentStatus: 'FREE',
      bookingStatus: 'CONFIRMED'
    });
    await booking.save();

    // Idempotent client & expert notification dispatch
    try {
      let expertUserId = service.expertId?.userId?._id || service.expertId?.userId;
      if (!expertUserId && service.expertId) {
        const expertProfileId = service.expertId._id || service.expertId;
        const profile = await ExpertProfile.findById(expertProfileId);
        expertUserId = profile?.userId;
      }

      const clientName = req.user.name || 'A client';
      const expertName = service.expertId?.userId?.name || service.expertId?.headline || 'the expert';

      // Client notification
      await Notification.findOneAndUpdate(
        {
          userId,
          bookingId: booking._id,
          type: 'BOOKING'
        },
        {
          $setOnInsert: {
            title: 'Free Consultation Confirmed',
            message: `Your free consultation with ${expertName} is confirmed for ${scheduledDate.toLocaleDateString()}.`,
            isRead: false
          }
        },
        { upsert: true, new: true }
      );

      // Expert notification
      if (expertUserId) {
        await Notification.findOneAndUpdate(
          {
            userId: expertUserId,
            bookingId: booking._id,
            type: 'BOOKING'
          },
          {
            $setOnInsert: {
              title: 'New Free Consultation Booked',
              message: `${clientName} has booked a free consultation with you for ${scheduledDate.toLocaleDateString()}.`,
              isRead: false
            }
          },
          { upsert: true, new: true }
        );
      }
    } catch (notifErr) {
      console.error("Free booking notification error:", notifErr);
    }

    return res.status(201).json({
      success: true,
      message: "Free consultation booked successfully",
      booking: {
        id: booking._id,
        amount: booking.amount,
        scheduledAt: booking.scheduledAt,
        bookingStatus: booking.bookingStatus,
        paymentStatus: booking.paymentStatus,
        serviceTitle: service.title,
        expertName: service.expertId?.userId?.name || service.expertId?.headline || 'Expert'
      }
    });

  } catch (error) {
    console.error("Book Free Service Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const verifyRazorpayPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !bookingId) {
      return res.status(400).json({
        success: false,
        message: "Missing required payment verification parameters"
      });
    }

    if (!process.env.RAZORPAY_KEY_SECRET) {
      console.error("RAZORPAY_KEY_SECRET is not configured");
      return res.status(500).json({ success: false, message: "Payment service configuration error" });
    }

    // 1. Timing-safe cryptographic HMAC-SHA256 signature verification
    const body = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
    const signatureBuffer = Buffer.from(typeof razorpay_signature === 'string' ? razorpay_signature : '', 'utf8');

    if (
      expectedBuffer.length !== signatureBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment signature"
      });
    }

    // 2. Verify booking existence & authenticated ownership
    const booking = await Booking.findById(bookingId).populate('serviceId expertId');
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    if (booking.userId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You do not own this booking."
      });
    }

    // 3. Enforce valid state transitions (prevent duplicate confirmation / replay)
    if (booking.paymentStatus === 'PAID' || booking.bookingStatus === 'CONFIRMED') {
      return res.status(400).json({
        success: false,
        message: "Booking has already been paid and confirmed"
      });
    }

    if (booking.paymentStatus !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: "Booking is not in a payable pending state"
      });
    }

    // 4. Verify payment order record matches the booking and client
    const payment = await Payment.findOne({
      razorpayOrderId: razorpay_order_id,
      bookingId: booking._id,
      userId: req.user.id
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Matching payment order not found for this booking"
      });
    }

    if (payment.paymentStatus === 'SUCCESS') {
      return res.status(400).json({
        success: false,
        message: "Payment for this order has already been processed"
      });
    }

    // 5. Atomic state transitions: Prevents concurrent requests from confirming the same booking twice
    const updatedBooking = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        userId: req.user.id,
        paymentStatus: 'PENDING',
        bookingStatus: 'PENDING'
      },
      {
        $set: {
          paymentStatus: 'PAID',
          bookingStatus: 'CONFIRMED'
        }
      },
      { new: true }
    ).populate('serviceId expertId');

    if (!updatedBooking) {
      return res.status(400).json({
        success: false,
        message: "Booking has already been paid and confirmed or is no longer in a payable state"
      });
    }

    // 6. Atomic payment record transition with compensation rollback if payment update fails
    let updatedPayment;
    try {
      updatedPayment = await Payment.findOneAndUpdate(
        {
          _id: payment._id,
          paymentStatus: 'PENDING'
        },
        {
          $set: {
            razorpayPaymentId: razorpay_payment_id,
            razorpaySignature: razorpay_signature,
            paymentStatus: 'SUCCESS'
          }
        },
        { new: true }
      );

      if (!updatedPayment) {
        // Rollback booking status if payment order was already processed concurrently
        await Booking.updateOne(
          { _id: booking._id },
          { $set: { paymentStatus: 'PENDING', bookingStatus: 'PENDING' } }
        );
        return res.status(400).json({
          success: false,
          message: "Payment for this order has already been processed"
        });
      }
    } catch (paymentErr) {
      // Rollback booking if payment record update encounters an error
      await Booking.updateOne(
        { _id: booking._id },
        { $set: { paymentStatus: 'PENDING', bookingStatus: 'PENDING' } }
      );
      throw paymentErr;
    }

    // 7. Idempotent client notification creation (prevents duplicate notification inserts)
    await Notification.findOneAndUpdate(
      {
        userId: req.user.id,
        bookingId: updatedBooking._id,
        type: 'PAYMENT'
      },
      {
        $setOnInsert: {
          title: 'Payment Successful',
          message: 'Your payment was successful and your booking has been confirmed.',
          isRead: false
        }
      },
      { upsert: true, new: true }
    );

    // 8. Idempotent expert notification creation using their User ID
    let expertUserId = updatedBooking.expertId?.userId?._id || updatedBooking.expertId?.userId;
    if (!expertUserId && updatedBooking.expertId) {
      const expertProfileId = updatedBooking.expertId._id || updatedBooking.expertId;
      const profile = await ExpertProfile.findById(expertProfileId);
      expertUserId = profile?.userId;
    }

    if (expertUserId) {
      await Notification.findOneAndUpdate(
        {
          userId: expertUserId,
          bookingId: updatedBooking._id,
          type: 'BOOKING'
        },
        {
          $setOnInsert: {
            title: 'New Booking Received',
            message: `You have a new booking scheduled for ${new Date(updatedBooking.scheduledAt).toLocaleDateString()}`,
            isRead: false
          }
        },
        { upsert: true, new: true }
      );
    }

    return res.status(200).json({
      success: true,
      message: "Payment verified successfully and booking confirmed!",
      booking: {
        id: updatedBooking._id,
        amount: updatedBooking.amount,
        scheduledAt: updatedBooking.scheduledAt,
        bookingStatus: updatedBooking.bookingStatus,
        paymentStatus: updatedBooking.paymentStatus,
        serviceTitle: updatedBooking.serviceId?.title,
        expertName: updatedBooking.expertId?.headline || 'Expert'
      }
    });

  } catch (error) {
    console.error("Verification Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getUserPayments = async (req, res) => {
  try {
    const userId = req.user.id;
    const { status, page = 1, limit = 10 } = req.query;

    const query = { userId };
    if (status) {
      query.paymentStatus = status;
    }

    const skip = (page - 1) * limit;

    const payments = await Payment.find(query)
      .populate('bookingId')
      .populate({
        path: 'bookingId',
        populate: [
          { path: 'serviceId', select: 'title price' },
          { path: 'expertId', select: 'headline' }
        ]
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const totalCount = await Payment.countDocuments(query);
    const totalPages = Math.ceil(totalCount / limit);

    return res.status(200).json({
      success: true,
      count: payments.length,
      totalCount,
      totalPages,
      currentPage: parseInt(page),
      data: payments.map((payment) => ({
        id: payment._id,
        transactionId: payment.razorpayPaymentId || payment.razorpayOrderId,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.paymentStatus,
        date: payment.createdAt,
        serviceName: payment.bookingId?.serviceId?.title,
        expertName: payment.bookingId?.expertId?.headline,
        bookingId: payment.bookingId?._id,
        bookingStatus: payment.bookingId?.bookingStatus,
        scheduledAt: payment.bookingId?.scheduledAt
      }))
    });
  } catch (error) {
    console.error("Get User Payments Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
