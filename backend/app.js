import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/auth.Routes.js';
import expertRoutes from './routes/expertRoutes.js';
import serviceRoutes from './routes/serviceRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import categoryRoutes from './routes/ExpertCategoryRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import userDashboardRoutes from './routes/userDashboardRoutes.js';
import expertDashboardRoutes from './routes/expertDashboardRoutes.js';
import availabilityRoutes from './routes/availabilityRoutes.js';
import callSessionRoutes from './routes/callSessionRoutes.js';
import disputeRoutes from './routes/disputeRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import payoutRoutes from './routes/payoutRoutes.js';
import adminFilterRoutes from './routes/adminFilterRoutes.js';

const app = express();

// 1. Configure trust proxy specifically for hosting environment (Render uses 1 proxy hop)
const trustProxyEnv = process.env.TRUST_PROXY;
if (trustProxyEnv !== undefined) {
  const parsed = Number(trustProxyEnv);
  app.set('trust proxy', isNaN(parsed) ? (trustProxyEnv === 'true' ? true : trustProxyEnv) : parsed);
} else if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use(helmet());

// 2. Configurable CORS with ALLOWED_ORIGINS, FRONTEND_URL, and local development defaults
const localDevOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
];

// Production & deployment-specific origins configured via environment variables
const envOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean)
  : [];

// Automatically include FRONTEND_URL if set in environment
const frontendEnvOrigin = process.env.FRONTEND_URL
  ? [process.env.FRONTEND_URL.trim().replace(/\/$/, '')]
  : [];

// Default deployment origin fallback (override via ALLOWED_ORIGINS in production)
const deploymentOrigins = ['https://advisory-frontend-eyrc.onrender.com'];

const allowedOrigins = Array.from(
  new Set([...localDevOrigins, ...envOrigins, ...frontendEnvOrigin, ...deploymentOrigins])
);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

// 3. Explicit request body limits (1mb is plenty for text/bio while blocking DoS)
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

app.get('/', (req, res) => {
  res.type('text/html').send('API is running...');
});

app.get('/api/v1/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is running',
  });
});

app.use('/admin', adminRoutes);
app.use('/auth', authRoutes);
app.use('/experts', expertRoutes);
app.use('/categories', categoryRoutes);
app.use('/services', serviceRoutes);
app.use('/bookings', bookingRoutes);
app.use('/reviews', reviewRoutes);
app.use('/payments', paymentRoutes);
app.use('/chat', chatRoutes);
app.use('/user-dashboard', userDashboardRoutes);
app.use('/expert-dashboard', expertDashboardRoutes);
app.use('/availability', availabilityRoutes);

app.use('/call-sessions', callSessionRoutes);
app.use('/disputes', disputeRoutes);
app.use('/notifications', notificationRoutes);
app.use('/payouts', payoutRoutes);
app.use('/admin/filter', adminFilterRoutes);

// 4. Standard 404 Catch-All Handler (returns JSON)
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// 5. Safe Global Error-Handling Middleware (never exposes stack traces in production)
app.use((err, req, res, next) => {
  const isDev = process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';

  if (isDev) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
  } else {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}: ${err.message || 'Internal Server Error'}`);
  }

  // Handle payload too large
  if (err.type === 'entity.too.large' || err.status === 413) {
    return res.status(413).json({
      success: false,
      message: 'Request payload too large',
    });
  }

  // Handle body parser syntax error (malformed JSON)
  if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400 && 'body' in err)) {
    return res.status(400).json({
      success: false,
      message: 'Malformed JSON payload',
    });
  }

  const statusCode = err.status || err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    message: isDev ? (err.message || 'Internal server error') : 'Internal server error',
  });
});

export default app;