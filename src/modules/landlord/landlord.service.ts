import { Status } from '@prisma/client';
import httpStatus from 'http-status';
import { prisma } from '../../lib/prisma';

const createHttpError = (statusCode: number, message: string) =>
  Object.assign(new Error(message), { statusCode });

const getRequestsForLandlord = async (landlordId: string) => {
  const requests = await prisma.rentalRequest.findMany({
    where: { property: { landlordId } },
    include: {
      property: true,
      tenant: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const requestIds = requests.map((req) => req.id);
  if (requestIds.length === 0) {
    return [];
  }

  const payments = await prisma.payment.findMany({
    where: { rentalRequestId: { in: requestIds } },
  });

  return requests.map((req) => {
    const reqPayments = payments.filter((p) => p.rentalRequestId === req.id);
    const totalPaid = reqPayments.reduce((sum, p) => sum + Number(p.amount), 0);
    return {
      ...req,
      totalPaid,
    };
  });
};

const getTourRequestsForLandlord = async (landlordId: string) => {
  return await prisma.tourRequest.findMany({
    where: { property: { landlordId } },
    include: {
      property: true,
      tenant: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
};

const updateRentalRequestStatus = async (requestId: string, landlordId: string, status: string) => {
  if (!Object.values(Status).includes(status as Status)) {
    throw createHttpError(httpStatus.BAD_REQUEST, 'Invalid rental status');
  }

  const rentalRequest = await prisma.rentalRequest.findUnique({
    where: { id: requestId },
    include: { property: { select: { landlordId: true } } },
  });

  if (!rentalRequest || rentalRequest.property.landlordId !== landlordId) {
    throw createHttpError(httpStatus.FORBIDDEN, 'Unauthorized or request not found!');
  }

  return await prisma.rentalRequest.update({
    where: { id: requestId },
    data: { status: status as Status },
  });
};

const updateTourRequestStatus = async (requestId: string, landlordId: string, status: string) => {
  if (!Object.values(Status).includes(status as Status)) {
    throw createHttpError(httpStatus.BAD_REQUEST, 'Invalid tour status');
  }

  const tourRequest = await prisma.tourRequest.findUnique({
    where: { id: requestId },
    include: { property: { select: { landlordId: true } } },
  });

  if (!tourRequest || tourRequest.property.landlordId !== landlordId) {
    throw createHttpError(httpStatus.FORBIDDEN, 'Unauthorized or request not found!');
  }

  return await prisma.tourRequest.update({
    where: { id: requestId },
    data: { status: status as Status },
  });
};

const updateProperty = async (propertyId: string, landlordId: string, payload: any) => {
  const property = await prisma.property.findUnique({
    where: { id: propertyId },
    select: { id: true, landlordId: true },
  });

  if (!property || property.landlordId !== landlordId) {
    throw createHttpError(httpStatus.FORBIDDEN, 'Property not found or unauthorized!');
  }

  return await prisma.property.update({
    where: { id: propertyId },
    data: payload,
  });
};

const deleteProperty = async (propertyId: string, landlordId: string) => {
  return await prisma.$transaction(async (tx) => {
    const property = await tx.property.findUnique({
      where: { id: propertyId },
      select: { id: true, landlordId: true },
    });

    if (!property || property.landlordId !== landlordId) {
      throw createHttpError(httpStatus.FORBIDDEN, 'Property not found or unauthorized!');
    }

    const rentalRequests = await tx.rentalRequest.findMany({
      where: { propertyId },
      select: { id: true },
    });

    const requestIds = rentalRequests.map((req) => req.id);

    if (requestIds.length > 0) {
      await tx.payment.deleteMany({
        where: { rentalRequestId: { in: requestIds } },
      });
      await tx.rentalRequest.deleteMany({
        where: { propertyId },
      });
    }

    await tx.review.deleteMany({ where: { propertyId } });
    await tx.tourRequest.deleteMany({ where: { propertyId } });

    return await tx.property.delete({
      where: { id: propertyId },
    });
  });
};

export const LandlordService = {
  getRequestsForLandlord,
  getTourRequestsForLandlord,
  updateRentalRequestStatus,
  updateTourRequestStatus,
  updateProperty,
  deleteProperty,
};
