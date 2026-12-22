import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { correlationMiddleware } from './middleware/context.js';
import { AppError, errorHandler } from './middleware/errorHandler.js';
import { healthRouter } from './routes/health.js';
import { geographyRouter } from './routes/geography.js';
import { categoriesRouter } from './routes/categories.js';
import { listingsRouter } from './routes/listings.js';
import { authRouter } from './routes/auth.js';
import { verificationRouter } from './routes/verification.js';
import { policyRouter } from './routes/policy.js';
import { openapiRouter } from './routes/openapi.js';
import { uploadsRouter } from './routes/uploads.js';
import { adminUsersRouter } from './routes/adminUsers.js';
import { ordersRouter } from './routes/orders.js';
import { notificationsRouter } from './routes/notifications.js';
import { messagesRouter } from './routes/messages.js';
import { sellersRouter } from './routes/sellers.js';
import { propertiesRouter } from './routes/properties.js';
import { siteConfigRouter } from './routes/siteConfig.js';
import { servicesRouter } from './routes/services.js';
import { commissionRulesRouter } from './routes/commissionRules.js';
import { savedSearchesRouter } from './routes/savedSearches.js';
import { aiRouter } from './routes/ai.js';
import { mobileOtaRouter } from './routes/mobileOta.js';
import { feedbackRouter } from './routes/feedback.js';
import { paymentsRouter } from './routes/payments.js';
import { analyticsRouter } from './routes/analytics.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: config.appOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(correlationMiddleware);

  const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: config.nodeEnv === 'test' ? 500 : 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many authentication attempts. Please try again later.',
      code: 'RATE_LIMITED',
    },
  });

  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/geography', geographyRouter);
  app.use('/api/v1/categories', categoriesRouter);
  app.use('/api/v1/listings', listingsRouter);
  app.use('/api/v1/auth', authRateLimiter, authRouter);
  app.use('/api/v1/verification', verificationRouter);
  app.use('/api/v1/policy', policyRouter);
  app.use('/api/v1/uploads', uploadsRouter);
  app.use('/api/v1/admin/users', adminUsersRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/messages', messagesRouter);
  app.use('/api/v1/sellers', sellersRouter);
  app.use('/api/v1/properties', propertiesRouter);
  app.use('/api/v1/site-config', siteConfigRouter);
  app.use('/api/v1/services', servicesRouter);
  app.use('/api/v1/commission-rules', commissionRulesRouter);
  app.use('/api/v1/saved-searches', savedSearchesRouter);
  app.use('/api/v1/ai', aiRouter);
  app.use('/api/v1/mobile/ota', mobileOtaRouter);
  app.use('/api/v1/feedback', feedbackRouter);
  app.use('/api/v1/payments', paymentsRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/openapi.json', openapiRouter);

  app.use((_req, _res, next) => {
    next(new AppError(404, 'ROUTE_NOT_FOUND', 'The requested API endpoint does not exist.'));
  });

  app.use(errorHandler);
  return app;
}
