// app.ts - builds the Express app WITHOUT starting a server, so tests can use it directly.
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { apiRouter } from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Behind a reverse proxy (nginx, a cloud load balancer) the real client IP is in a header.
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1);

  app.use(helmet());                                              // secure HTTP headers
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true })); // only our frontend may call the API
  app.use('/api/v1/files', express.json({ limit: '15mb' }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use('/api', apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler); // must be last
  return app;
}
