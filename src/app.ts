import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import httpStatus from 'http-status';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { ApplicationRoutes } from './routes';
import globalErrorHandler from './middlewares/globalErrorHandler';
import { adminDemo } from './middlewares/adminDemo';
import { auth } from './middlewares/auth';
import { imageFileFilter, MAX_UPLOAD_SIZE_BYTES } from './middlewares/upload';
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

const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (_req, _file, cb) {
    cb(null, uploadDir);
  },
  filename: function (_req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const diskUpload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
  fileFilter: imageFileFilter,
});

app.use('/uploads', express.static(uploadDir));

app.post('/api/upload', auth(), diskUpload.single('image'), (req: Request, res: Response) => {
  if (!req.file) {
    return res.status(httpStatus.BAD_REQUEST).json({ success: false, message: 'No file uploaded' });
  }
  const imageUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
  res.status(httpStatus.OK).json({
    success: true,
    message: 'File uploaded successfully',
    data: { url: imageUrl },
  });
});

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
