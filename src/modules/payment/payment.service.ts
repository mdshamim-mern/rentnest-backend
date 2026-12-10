import { Status } from '@prisma/client';
import httpStatus from 'http-status';
import Stripe from 'stripe';
import { prisma } from '../../lib/prisma';
import config from '../../config';

const stripeKey = config.stripe?.secret_key || process.env.STRIPE_SECRET_KEY || '';
const stripe = new Stripe(stripeKey, {
  apiVersion: '2023-10-16' as any,
});

const createHttpError = (statusCode: number, message: string) =>
  Object.assign(new Error(message), { statusCode });

const createPaymentSession = async (
  tenantId: string,
  rentalRequestId: string,
  frontendUrl: string
) => {
  const rentalRequest = await prisma.rentalRequest.findUnique({
    where: { id: rentalRequestId },
    include: { property: true },
  });

  if (!rentalRequest) {
    throw createHttpError(httpStatus.NOT_FOUND, 'Rental request not found');
  }

  if (rentalRequest.tenantId !== tenantId) {
    throw createHttpError(httpStatus.FORBIDDEN, 'Forbidden: you do not own this rental request');
  }

  if (rentalRequest.status === Status.ACTIVE || rentalRequest.status === Status.COMPLETED) {
    throw createHttpError(httpStatus.CONFLICT, 'This rental request is already paid/active');
  }

  if (rentalRequest.status === Status.REJECTED) {
    throw createHttpError(httpStatus.BAD_REQUEST, 'Cannot pay for a rejected rental request');
  }

  const overlappingActive = await prisma.rentalRequest.findFirst({
    where: {
      propertyId: rentalRequest.propertyId,
      id: { not: rentalRequest.id },
      status: Status.ACTIVE,
      startDate: { lt: rentalRequest.endDate },
      endDate: { gt: rentalRequest.startDate },
    },
  });

  if (overlappingActive) {
    throw createHttpError(
      httpStatus.CONFLICT,
      'This property is already booked for the selected dates'
    );
  }

  const baseRent = Number(rentalRequest.property.price);
  const serviceCharge = Number(rentalRequest.property.serviceCharge || 0);
  const amountInCents = Math.round(baseRent * 100);
  const serviceChargeInCents = Math.round(serviceCharge * 100);

  if (amountInCents <= 0) {
    throw createHttpError(httpStatus.BAD_REQUEST, 'Invalid property rent amount');
  }

  const line_items: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    {
      price_data: {
        currency: 'usd',
        product_data: {
          name: `RentNest Property Rent - ${rentalRequest.property.title}`,
        },
        unit_amount: amountInCents,
      },
      quantity: 1,
    },
  ];

  if (serviceChargeInCents > 0) {
    line_items.push({
      price_data: {
        currency: 'usd',
        product_data: {
          name: 'Service Charge',
        },
        unit_amount: serviceChargeInCents,
      },
      quantity: 1,
    });
  }

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    line_items,
    mode: 'payment',
    metadata: {
      rentalRequestId: rentalRequest.id,
      tenantId: rentalRequest.tenantId,
      propertyId: rentalRequest.propertyId,
    },
    success_url: `${frontendUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&rentalRequestId=${rentalRequest.id}`,
    cancel_url: `${frontendUrl}/payment/cancel`,
  });

  return {
    url: session.url,
    sessionId: session.id,
  };
};

const finalizeVerifiedPayment = async (
  rentalRequestId: string,
  transactionId: string,
  amountPaid: number,
  expectedTenantId?: string
) => {
  return await prisma.$transaction(async (tx) => {
    const existingPayment = await tx.payment.findUnique({
      where: { transactionId },
    });

    if (existingPayment) {
      return existingPayment;
    }

    const rentalRequest = await tx.rentalRequest.findUnique({
      where: { id: rentalRequestId },
      include: { property: true },
    });

    if (!rentalRequest) {
      throw createHttpError(httpStatus.NOT_FOUND, 'Rental request not found');
    }

    if (expectedTenantId && rentalRequest.tenantId !== expectedTenantId) {
      throw createHttpError(httpStatus.FORBIDDEN, 'Forbidden: rental request ownership mismatch');
    }

    const overlappingActive = await tx.rentalRequest.findFirst({
      where: {
        propertyId: rentalRequest.propertyId,
        id: { not: rentalRequest.id },
        status: Status.ACTIVE,
        startDate: { lt: rentalRequest.endDate },
        endDate: { gt: rentalRequest.startDate },
      },
    });

    if (overlappingActive) {
      throw createHttpError(
        httpStatus.CONFLICT,
        'Double-booking conflict: property is already active for these dates'
      );
    }

    const payment = await tx.payment.create({
      data: {
        rentalRequest: { connect: { id: rentalRequestId } },
        amount: amountPaid,
        transactionId,
        status: 'PAID',
      },
    });

    await tx.rentalRequest.update({
      where: { id: rentalRequestId },
      data: { status: Status.ACTIVE },
    });

    await tx.property.update({
      where: { id: rentalRequest.propertyId },
      data: { isAvailable: false },
    });

    return payment;
  });
};

const verifyAndSavePayment = async (tenantId: string, sessionId: string) => {
  if (!sessionId) {
    throw createHttpError(httpStatus.BAD_REQUEST, 'Stripe sessionId is required for verification');
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (session.payment_status !== 'paid') {
    throw createHttpError(httpStatus.PAYMENT_REQUIRED, 'Stripe payment is not completed');
  }

  const rentalRequestId = session.metadata?.rentalRequestId;
  const sessionTenantId = session.metadata?.tenantId;

  if (!rentalRequestId || sessionTenantId !== tenantId) {
    throw createHttpError(httpStatus.FORBIDDEN, 'Invalid payment session metadata');
  }

  const transactionId =
    typeof session.payment_intent === 'string' ? session.payment_intent : session.id;
  const amountPaid = (session.amount_total || 0) / 100;

  return await finalizeVerifiedPayment(rentalRequestId, transactionId, amountPaid, tenantId);
};

const handleStripeWebhook = async (rawBody: Buffer, signature: string) => {
  const webhookSecret = config.stripe?.webhook_secret || process.env.STRIPE_WEBHOOK_SECRET || '';
  if (!webhookSecret) {
    throw createHttpError(httpStatus.INTERNAL_SERVER_ERROR, 'Stripe webhook secret is not configured');
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err: any) {
    throw createHttpError(httpStatus.BAD_REQUEST, `Webhook signature verification failed: ${err.message}`);
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status === 'paid' && session.metadata?.rentalRequestId) {
      const transactionId =
        typeof session.payment_intent === 'string' ? session.payment_intent : session.id;
      const amountPaid = (session.amount_total || 0) / 100;

      await finalizeVerifiedPayment(
        session.metadata.rentalRequestId,
        transactionId,
        amountPaid,
        session.metadata.tenantId
      );
    }
  }

  return { received: true };
};

const getMyPayments = async (tenantId: string) => {
  return await prisma.payment.findMany({
    where: {
      rentalRequest: {
        tenantId,
      },
    },
    include: {
      rentalRequest: {
        include: {
          property: true,
        },
      },
    },
  });
};

const getPaymentById = async (paymentId: string, tenantId: string) => {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      rentalRequest: {
        include: {
          property: true,
        },
      },
    },
  });

  if (!payment || payment.rentalRequest.tenantId !== tenantId) {
    throw createHttpError(httpStatus.FORBIDDEN, 'Payment not found or unauthorized!');
  }

  return payment;
};

export const PaymentService = {
  createPaymentSession,
  verifyAndSavePayment,
  handleStripeWebhook,
  getMyPayments,
  getPaymentById,
};
