import { prisma } from '../../lib/prisma';

const createTourRequest = async (tenantId: string, propertyId: string) => {
  return await prisma.tourRequest.create({
    data: {
      tenantId,
      propertyId,
    },
  });
};

const getLandlordTourRequests = async (landlordId: string) => {
  return await prisma.tourRequest.findMany({
    where: {
      property: { landlordId },
    },
    include: {
      property: true,
      tenant: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
};

const getMyTourRequests = async (tenantId: string) => {
  return await prisma.tourRequest.findMany({
    where: { tenantId },
    include: { property: true },
    orderBy: { createdAt: 'desc' },
  });
};

export const TourService = {
  createTourRequest,
  getLandlordTourRequests,
  getMyTourRequests,
};
