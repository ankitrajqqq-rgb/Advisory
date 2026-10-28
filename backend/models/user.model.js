import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true
    },
    password: {
        type: String,
        required: true
    },
    googleId: {
        type: String
    },
    phone: {
        type: String
    },
    role: {
        type: String,
        enum: ['USER', 'EXPERT', 'ADMIN'],
        default: 'USER'
    },
    avatar: {
        type: String
    },
    isEmailVerified: {
        type: Boolean,
        default: false
    },
    isVerified: {
        type: Boolean,
        default: false
    },
    status: {
        type: String,
        enum: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
        default: 'ACTIVE'
    },
    isActive: {
        type: Boolean,
        default: true
    },
    otp: {
        type: String
    },
    otpExpires: {
        type: Date
    },
    otpLastSent: {
        type: Date
    },
    otpAttempts: {
        type: Number,
        default: 0
    }
}, { timestamps: true });

const User = mongoose.model('User', userSchema);
export default User;
