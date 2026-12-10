import { Role } from '@prisma/client';
import httpStatus from 'http-status';
import { prisma } from '../../lib/prisma';

const createSavedSearchIntoDB = async (payload: any) => {
  const allowedFields = {
    userId: payload.userId,
    searchTerm: payload.searchTerm,
    selectedLocation: payload.selectedLocation,
    searchMode: payload.searchMode,
    selectedCategory: payload.selectedCategory,
    propertyType: payload.propertyType,
    minPrice: payload.minPrice,
    maxPrice: payload.maxPrice,
    beds: payload.beds,
    baths: payload.baths,
    minArea: payload.minArea,
    maxArea: payload.maxArea,
    rentFor: payload.rentFor,
    furnished: payload.furnished,
    amenities: payload.amenities,
  };

  const cleanPayload: any = {};

  Object.keys(allowedFields).forEach((key) => {
    const val = (allowedFields as any)[key];
    if (val !== undefined && val !== '' && val !== 'all') {
      cleanPayload[key] = val;
    }
  });

  const existingSearch = await prisma.savedSearch.findFirst({
    where: cleanPayload,
  });

  if (existingSearch) {
    throw new Error('This exact search is already saved.');
  }

  const result = await prisma.savedSearch.create({
    data: cleanPayload,
  });
  return result;
};

const getAllSavedSearchesFromDB = async (userId: string, role: string) => {
  const whereCondition: any = {};

  if (role !== Role.ADMIN) {
    whereCondition.userId = String(userId);
  }

  const result = await prisma.savedSearch.findMany({
    where: whereCondition,
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: {
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });
  return result;
};

const deleteSavedSearchFromDB = async (id: string, userId: string, role: string) => {
  const existing = await prisma.savedSearch.findUnique({
    where: { id: String(id) },
    select: { id: true, userId: true },
  });

  if (!existing) {
    throw Object.assign(new Error('Saved search not found'), { statusCode: httpStatus.NOT_FOUND });
  }

  if (role !== Role.ADMIN && existing.userId !== String(userId)) {
    throw Object.assign(new Error('Forbidden: you do not own this saved search'), { statusCode: httpStatus.FORBIDDEN });
  }

  const result = await prisma.savedSearch.delete({
    where: { id: String(id) },
  });
  return result;
};

export const SavedSearchService = {
  createSavedSearchIntoDB,
  getAllSavedSearchesFromDB,
  deleteSavedSearchFromDB,
};
