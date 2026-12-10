import { Role, Status } from '@prisma/client';
import httpStatus from 'http-status';
import { prisma } from '../../lib/prisma';

type ActorContext = {
  id: string;
  role: string;
};

const createRentalRequest = async (tenantId: string, payload: any) => {
  return await prisma.rentalRequest.create({
    data: {
      startDate: new Date(payload.startDate),
      endDate: new Date(payload.endDate),
      property: {
        connect: { id: payload.propertyId },
      },
      tenant: {
        connect: { id: tenantId },
      },
    },
    include: { tenant: true, property: true },
  });
};

const getAllRentalRequests = async () => {
  return await prisma.rentalRequest.findMany({
    include: { tenant: true, property: true },
  });
};

const getMyRentals = async (tenantId: string) => {
  return await prisma.rentalRequest.findMany({
    where: { tenantId },
    include: { property: true },
  });
};

const getRentalById = async (id: string, tenantId: string) => {
  const rental = await prisma.rentalRequest.findUnique({
    where: { id },
    include: { property: true, tenant: true },
  });

  if (!rental || rental.tenantId !== tenantId) {
    throw Object.assign(new Error('Rental request not found or unauthorized!'), {
      statusCode: httpStatus.FORBIDDEN,
    });
  }

  return rental;
};

const updateRentalRequestStatus = async (id: string, status: Status, actor: ActorContext) => {
  if (!Object.values(Status).includes(status)) {
    throw Object.assign(new Error('Invalid rental status'), {
      statusCode: httpStatus.BAD_REQUEST,
    });
  }

  const existing = await prisma.rentalRequest.findUnique({
    where: { id },
    include: {
      property: {
        select: { landlordId: true },
      },
    },
  });

  if (!existing) {
    throw Object.assign(new Error('Rental request not found'), {
      statusCode: httpStatus.NOT_FOUND,
    });
  }

  if (actor.role !== Role.ADMIN && existing.property.landlordId !== actor.id) {
    throw Object.assign(new Error('Forbidden: you do not own this property'), {
      statusCode: httpStatus.FORBIDDEN,
    });
  }

  return await prisma.rentalRequest.update({
    where: { id },
    data: { status },
  });
};

export const RentalService = {
  createRentalRequest,
  getAllRentalRequests,
  getMyRentals,
  getRentalById,
  updateRentalRequestStatus,
};
