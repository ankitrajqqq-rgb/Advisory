import ExpertProfile from '../models/ExpertProfile.models.js';

/**
 * Middleware to enforce expert privileges on server-side routes.
 * Requires verifyToken to be called beforehand.
 * Allows access if:
 * 1. User has ADMIN role, OR
 * 2. User has EXPERT role AND an approved ExpertProfile (isVerified = true, verificationStatus = 'VERIFIED')
 */
export const verifyExpert = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Access denied. Authentication required."
      });
    }

    // Role check: must be EXPERT or ADMIN
    if (req.user.role !== 'EXPERT' && req.user.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: "Access denied. Expert privileges required."
      });
    }

    // ADMIN has full access
    if (req.user.role === 'ADMIN') {
      return next();
    }

    // For EXPERT role, verify that expert profile exists and is approved
    const expertProfile = await ExpertProfile.findOne({ userId: req.user.id });
    if (!expertProfile) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Expert profile not found."
      });
    }

    if (expertProfile.verificationStatus === 'REJECTED') {
      return res.status(403).json({
        success: false,
        message: "Access denied. Your expert profile was rejected."
      });
    }

    if (!expertProfile.isVerified || expertProfile.verificationStatus !== 'VERIFIED') {
      return res.status(403).json({
        success: false,
        message: "Access denied. Your expert profile is pending approval."
      });
    }

    req.expertProfile = expertProfile;
    next();
  } catch (error) {
    console.error("Expert Middleware Error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};
