/**
 * In-Memory Sliding Window Rate Limiting Middleware
 * Zero-dependency, thread-safe for single-instance Node deployments.
 */

const hitMap = new Map();

// Periodic sweep to prevent memory leaks (runs every 5 mins, unref'd)
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, records] of hitMap.entries()) {
    const validRecords = records.filter((ts) => ts > now);
    if (validRecords.length === 0) {
      hitMap.delete(key);
    } else {
      hitMap.set(key, validRecords);
    }
  }
}, 5 * 60 * 1000);

if (cleanupTimer.unref) {
  cleanupTimer.unref();
}

/**
 * Creates an Express rate-limiting middleware instance.
 *
 * @param {Object} options
 * @param {number} options.windowMs - Time window in milliseconds
 * @param {number} options.max - Maximum allowed requests within windowMs
 * @param {string} options.message - Error message on throttle
 * @param {string} [options.prefix] - Prefix for cache keys to segregate endpoints
 */
export const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 100,
  message = "Too many requests. Please try again later.",
  prefix = "rl",
}) => {
  return (req, res, next) => {
    // Only in test environment, allow explicit bypass header
    if (process.env.NODE_ENV === 'test' && req.headers['x-bypass-rate-limit'] === 'true') {
      return next();
    }

    // Rely on Express's securely resolved req.ip (configured via trust proxy),
    // with a safe fallback to socket remote address. Do not parse raw X-Forwarded-For.
    const ip = req.ip || req.socket?.remoteAddress || '127.0.0.1';

    const key = `${prefix}:${ip}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    const existingHits = hitMap.get(key) || [];
    const validHits = existingHits.filter((ts) => ts > windowStart);

    if (validHits.length >= max) {
      const oldestHit = validHits[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestHit + windowMs - now) / 1000));

      res.setHeader('Retry-After', retryAfterSeconds);
      res.setHeader('RateLimit-Limit', max);
      res.setHeader('RateLimit-Remaining', 0);
      res.setHeader('RateLimit-Reset', retryAfterSeconds);

      return res.status(429).json({
        success: false,
        message: message.replace('{seconds}', retryAfterSeconds),
      });
    }

    validHits.push(now);
    hitMap.set(key, validHits);

    res.setHeader('RateLimit-Limit', max);
    res.setHeader('RateLimit-Remaining', Math.max(0, max - validHits.length));

    next();
  };
};

/**
 * Pre-configured rate limiters for authentication endpoints
 */

// Function to clear hit records (primarily used by test suites between test runs)
export const resetRateLimiter = () => {
  hitMap.clear();
};

// Login limiter: 25 attempts per 15 minutes per IP
export const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: "Too many login attempts. Please wait a few minutes before trying again.",
  prefix: "auth_login",
});

// Verify OTP limiter: 20 requests per 15 minutes per IP
export const verifyOtpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many OTP verification requests from this IP. Please wait a few minutes.",
  prefix: "auth_verify",
});

// Resend OTP limiter: 10 requests per 15 minutes per IP (layered over 60s cooldown)
export const resendOtpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many OTP resend requests from this IP. Please wait a few minutes.",
  prefix: "auth_resend",
});
