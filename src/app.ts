import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import config from './app/config';
import globalErrorHandler from './app/errors/globalErrorHandler';
import requestLimit from './app/middleware/requestLimit';
import notFound from './app/middleware/notFound';
import { AllRoutes } from './app/routes';
import sendResponse from './app/utils/sendResponse';

const app = express();

app.disable('x-powered-by');
// In production one proxy (the host) sits in front and reports the visitor's
// address. Locally nothing does, so the header must not be trusted.
app.set('trust proxy', config.isProduction ? 1 : false);

app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.use(requestLimit);
app.use(cors({ origin: config.clientUrls, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/', (_req, res) => {
  sendResponse(res, "Welcome to Mashud's Portfolio API");
});

app.use('/api', AllRoutes);
app.use(notFound);
app.use(globalErrorHandler);

export default app;
