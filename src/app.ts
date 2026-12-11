import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import httpStatus from 'http-status';
import { ApplicationRoutes } from './routes';
import globalErrorHandler from './middlewares/globalErrorHandler';
import { adminDemo } from './middlewares/adminDemo';
import { auth } from './middlewares/auth';
import { upload } from './middlewares/upload';
import { uploadBufferToCloudinary } from './utils/cloudinary';
import { PaymentController } from './modules/payment/payment.controller';

const app: Application = express();

app.disable('x-powered-by');

const defaultOrigins = [
  'http://localhost:3000',
  'https://rentnest-frontend-re44.vercel.app',
  'https://rentnest-frontend-delta.vercel.app',
];

const envOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const allowedOrigins = new Set([...defaultOrigins, ...envOrigins]);

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
      } else {
        callback(Object.assign(new Error('Not allowed by CORS'), { statusCode: httpStatus.FORBIDDEN }));
      }
    },
    credentials: true,
  })
);

app.post(
  '/api/payments/webhook',
  express.raw({ type: 'application/json' }),
  PaymentController.handleWebhook
);

app.use(express.json({ limit: '1mb' }));
app.use('/api', adminDemo);
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.post(
  '/api/upload',
  auth(),
  upload.single('image'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        return res
          .status(httpStatus.BAD_REQUEST)
          .json({ success: false, message: 'No file uploaded' });
      }

      const uploaded = await uploadBufferToCloudinary(req.file.buffer, 'rentnest/uploads');

      return res.status(httpStatus.OK).json({
        success: true,
        message: 'File uploaded successfully',
        data: {
          url: uploaded.secure_url,
          publicId: uploaded.public_id,
        },
      });
    } catch (error) {
      return next(error);
    }
  }
);

app.get('/health', (_req: Request, res: Response) => {
  res.status(httpStatus.OK).json({
    success: true,
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', ApplicationRoutes);

app.get('/', (_req: Request, res: Response) => {
  res.status(httpStatus.OK).json({
    success: true,
    message: 'RentNest Server is running perfectly!',
  });
});

app.use(globalErrorHandler);

app.use((req: Request, res: Response) => {
  res.status(httpStatus.NOT_FOUND).json({
    success: false,
    message: 'API Not Found',
    errorDetails: {
      path: req.originalUrl,
      message: 'Your requested path is not found on this server',
    },
  });
});

export default app;
