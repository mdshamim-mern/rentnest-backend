import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { PaymentService } from './payment.service';

const getActorId = (req: Request) => {
  const user = (req as any).user;
  return String(user?.userId || user?.id || '');
};

const createPaymentSession = catchAsync(async (req: Request, res: Response) => {
  const tenantId = getActorId(req);
  const { rentalRequestId } = req.body;
  const frontendUrl = req.headers.origin || process.env.FRONTEND_URL || 'http://localhost:3000';

  if (!rentalRequestId) {
    return res.status(httpStatus.BAD_REQUEST).json({
      success: false,
      message: 'rentalRequestId is required',
    });
  }

  const result = await PaymentService.createPaymentSession(tenantId, rentalRequestId, frontendUrl);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Payment session created successfully',
    data: result,
  });
});

const savePayment = catchAsync(async (req: Request, res: Response) => {
  const tenantId = getActorId(req);
  const sessionId = String(req.body.sessionId || req.body.session_id || '');

  const result = await PaymentService.verifyAndSavePayment(tenantId, sessionId);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Payment verified and rental status updated to ACTIVE successfully',
    data: result,
  });
});

const handleWebhook = catchAsync(async (req: Request, res: Response) => {
  const signature = req.headers['stripe-signature'] as string;
  if (!signature) {
    return res.status(httpStatus.BAD_REQUEST).json({
      success: false,
      message: 'Missing stripe-signature header',
    });
  }

  const result = await PaymentService.handleStripeWebhook(req.body as Buffer, signature);

  res.status(httpStatus.OK).json(result);
});

const getMyPayments = catchAsync(async (req: Request, res: Response) => {
  const tenantId = getActorId(req);
  const result = await PaymentService.getMyPayments(tenantId);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Payments retrieved successfully',
    data: result,
  });
});

const getPaymentById = catchAsync(async (req: Request, res: Response) => {
  const tenantId = getActorId(req);
  const paymentId = req.params.id as string;
  const result = await PaymentService.getPaymentById(paymentId, tenantId);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Payment details retrieved successfully',
    data: result,
  });
});

export const PaymentController = {
  createPaymentSession,
  savePayment,
  handleWebhook,
  getMyPayments,
  getPaymentById,
};
