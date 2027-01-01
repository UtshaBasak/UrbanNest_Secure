import express from 'express';
import { readFileSync } from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { authLimiter, apiLimiter } from './middleware/rateLimit.js';
import { turnstileSiteKey, TURNSTILE_ORIGIN } from './config/turnstile.js';
import { csrfProtection, csrfTokenHandler } from './middleware/csrf.js';
import { withSiteVerification } from './utils/siteVerification.js';

// Import routes
import authRoutes from './routes/authRoutes.js';
import propertyRoutes from './routes/propertyRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import userRoutes from './routes/userRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import ratingRoutes from './routes/ratingRoutes.js';
import leaveRequestRoutes from './routes/leaveRequestRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import chatRoutes from './routes/chatRoutes.js';

/**
 * Build the Express app: middleware, routes and error handling.
 *
 * Importing this module neither connects to the database nor opens a port, so
 * tests can load it on its own. server.js does both when the API starts.
 */
export function createApp() {
  const app = express();

  const botCheckOrigin = turnstileSiteKey() ? [TURNSTILE_ORIGIN] : [];

  // Security middleware
  // The CSP allows only our own scripts and API. Images may be listing URLs or
  // uploaded data URIs; React sets inline style attributes, so styles need
  // 'unsafe-inline'.
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        // Cloudflare's widget, only on sites that switched it on
        scriptSrc: ["'self'", ...botCheckOrigin],
        frameSrc: botCheckOrigin.length ? botCheckOrigin : ["'none'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"]
      }
    }
  }));

  // Behind a reverse proxy (e.g. Render) use the client IP from X-Forwarded-For,
  // otherwise every visitor shares one rate-limit bucket and IP binding is moot
  if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  const allowedOrigins = [
    process.env.CLIENT_URL,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://urbannest-frontend-bt7n.onrender.com'
  ].filter(Boolean);

  // Force HTTPS in production, before anything else answers the request.
  // The target comes from our own list, never from the Host header the client
  // sent, so a forged header cannot redirect a visitor to another site.
  if (process.env.NODE_ENV === 'production') {
    const ownHosts = [
      process.env.RENDER_EXTERNAL_HOSTNAME,
      ...allowedOrigins.filter((origin) => origin.startsWith('https://')).map((origin) => URL.parse(origin)?.host)
    ].filter(Boolean);
    // Where requests for an unknown host go, e.g. those of a health check
    const mainHost = process.env.RENDER_EXTERNAL_HOSTNAME
      || (process.env.CLIENT_URL?.startsWith('https://') && URL.parse(process.env.CLIENT_URL)?.host);
    app.use((req, res, next) => {
      if (req.get('x-forwarded-proto') === 'https') return next();
      const host = ownHosts.find((own) => own === req.get('host')) || mainHost;
      if (!host) return res.status(400).json({ message: 'Please use HTTPS' });
      // Keep the path and query, but always force our own scheme and host
      const target = URL.parse(req.originalUrl, `https://${host}`) || new URL(`https://${host}`);
      target.protocol = 'https:';
      target.host = host;
      res.redirect(target.href);
    });
  }

  // Rate limiting
  app.use('/api', apiLimiter);
  app.use('/api/auth', authLimiter);

  // CORS configuration
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      if (process.env.NODE_ENV !== 'production') {
        return callback(null, true);
      }
      // Unknown origins get no CORS headers (the browser blocks the response)
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-XSRF-TOKEN']
  }));

  // Body parsing middleware
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  // cookie-parser turns "j:{...}" cookies into objects, which could end up as
  // query operators in a database filter. All our cookies are plain strings.
  app.use((req, res, next) => {
    for (const [name, value] of Object.entries(req.cookies)) {
      if (typeof value !== 'string') delete req.cookies[name];
    }
    next();
  });
  // Every state-changing API request must carry the CSRF token (see middleware/csrf.js)
  app.use('/api', csrfProtection);
  app.get('/api/csrf-token', csrfTokenHandler);
  // Express 5 leaves req.body undefined when no body was parsed; controllers
  // destructure it, so keep the Express 4 behaviour of an empty object.
  app.use((req, res, next) => {
    if (req.body === undefined) req.body = {};
    next();
  });

  // Logging
  if (process.env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
  }

  // Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/properties', propertyRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/ratings', ratingRoutes);
  app.use('/api/leave-requests', leaveRequestRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/chat', chatRoutes);

  // Health check
  app.get('/api/health', (req, res) => {
    // Render names the commit it runs. The "Live site" workflow waits for it after a merge.
    res.json({
      message: 'Server is running',
      timestamp: new Date().toISOString(),
      commit: process.env.RENDER_GIT_COMMIT || null
    });
  });

  // Serve frontend static files in production
  if (process.env.NODE_ENV === 'production') {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const distPath = path.join(__dirname, '../frontend/dist');

    const indexPath = path.join(distPath, 'index.html');
    // Read once at the start: the setting and the built page do not change while the site runs
    const verifiedPage = process.env.GOOGLE_SITE_VERIFICATION
      ? withSiteVerification(readFileSync(indexPath, 'utf8'))
      : null;

    // The page itself is left to the route below, so that "/" carries the tag too
    app.use(express.static(distPath, { index: false }));

    // Serve index.html for non-API routes (client-side routing)
    app.get(/^\/(?!api).*/, (req, res) => {
      if (verifiedPage) return res.type('html').send(verifiedPage);
      res.sendFile(indexPath);
    });
  }

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ message: 'Route not found' });
  });

  // Global error handler (must be registered last)
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    // Client errors raised by body parsing (bad JSON, payload too large)
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ message: 'Request is too large. Try smaller or fewer images.' });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ message: 'Malformed JSON in request body' });
    }
    console.error(err.stack);
    res.status(err.status || 500).json({
      message: 'Something went wrong!',
      error: process.env.NODE_ENV === 'development' ? err.message : {}
    });
  });

  return app;
}
