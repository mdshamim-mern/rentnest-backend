import { Role } from '@prisma/client';
import httpStatus from 'http-status';
import { prisma } from '../../lib/prisma';
import { cacheGet, cacheSet, cacheInvalidatePattern } from '../../lib/redis';

type ActorContext = {
  id: string;
  role: string;
};

const ALLOWED_SORT_FIELDS = new Set(['createdAt', 'price', 'floorArea', 'bedrooms']);
const PROPERTY_LIST_CACHE_PREFIX = 'properties:list:';
const PROPERTY_LIST_TTL_SECONDS = 60;

const buildListCacheKey = (filters: Record<string, unknown>): string => {
  const sortedEntries = Object.entries(filters)
    .filter(([, value]) => value !== undefined && value !== '' && value !== 'all')
    .sort(([a], [b]) => a.localeCompare(b));
  return `${PROPERTY_LIST_CACHE_PREFIX}${JSON.stringify(sortedEntries)}`;
};

const createHttpError = (statusCode: number, message: string) => {
  return Object.assign(new Error(message), { statusCode });
};

const assertPropertyOwnership = async (propertyId: string, actor: ActorContext) => {
  const existing = await prisma.property.findUnique({
    where: { id: propertyId },
    select: { id: true, landlordId: true },
  });

  if (!existing) {
    throw createHttpError(httpStatus.NOT_FOUND, 'Property not found');
  }

  if (actor.role !== Role.ADMIN && existing.landlordId !== actor.id) {
    throw createHttpError(httpStatus.FORBIDDEN, 'Forbidden: you do not own this property');
  }
};

const createProperty = async (landlordId: string, payload: any) => {
  const { categoryId, ...propertyData } = payload;

  const result = await prisma.property.create({
    data: {
      ...propertyData,
      landlord: {
        connect: { id: landlordId },
      },
      category: {
        connect: { id: categoryId },
      },
    },
    include: {
      category: true,
      landlord: {
        select: { id: true, name: true, email: true, phone: true, whatsapp: true, profile: true },
      },
    },
  });

  await cacheInvalidatePattern(`${PROPERTY_LIST_CACHE_PREFIX}*`);
  return result;
};

const getAllProperties = async (filters: any) => {
  const cacheKey = buildListCacheKey(filters || {});
  const cached = await cacheGet<any[]>(cacheKey);
  if (cached) {
    return cached;
  }

  const {
    location,
    searchTerm,
    minPrice,
    maxPrice,
    categoryId,
    propertyType,
    minArea,
    maxArea,
    beds,
    baths,
    amenities,
    rentFor,
    furnished,
    landlordId,
    page,
    limit,
    sortBy,
    sortOrder,
  } = filters;

  const whereConditions: any = {};

  if (landlordId) {
    whereConditions.landlordId = landlordId;
  }

  if (location && location !== 'all') {
    whereConditions.location = { contains: location, mode: 'insensitive' };
  }

  if (searchTerm) {
    whereConditions.OR = [
      { title: { contains: searchTerm, mode: 'insensitive' } },
      { location: { contains: searchTerm, mode: 'insensitive' } },
    ];
  }

  if (minPrice || maxPrice) {
    whereConditions.price = {};
    if (minPrice) whereConditions.price.gte = Number(minPrice);
    if (maxPrice) whereConditions.price.lte = Number(maxPrice);
  }

  if (minArea || maxArea) {
    whereConditions.floorArea = {};
    if (minArea) whereConditions.floorArea.gte = Number(minArea);
    if (maxArea) whereConditions.floorArea.lte = Number(maxArea);
  }

  if (categoryId && categoryId !== 'all') {
    whereConditions.categoryId = categoryId;
  }

  if (propertyType && propertyType !== 'all') {
    whereConditions.propertyType = propertyType;
  }

  if (beds && beds !== 'all') {
    if (beds === 'studio') {
      whereConditions.bedrooms = 0;
    } else if (String(beds).includes('+')) {
      whereConditions.bedrooms = { gte: Number(String(beds).replace('+', '')) };
    } else {
      whereConditions.bedrooms = Number(beds);
    }
  }

  if (baths && baths !== 'all') {
    if (String(baths).includes('+')) {
      whereConditions.bathrooms = { gte: Number(String(baths).replace('+', '')) };
    } else {
      whereConditions.bathrooms = Number(baths);
    }
  }

  if (amenities) {
    const amenitiesArray = Array.isArray(amenities) ? amenities : String(amenities).split(',');
    if (amenitiesArray.length > 0) {
      whereConditions.amenities = { hasEvery: amenitiesArray };
    }
  }

  if (rentFor && rentFor !== 'all') {
    whereConditions.rentFor = { has: rentFor };
  }

  if (furnished && furnished !== 'all') {
    whereConditions.furnished = furnished;
  }

  const parsedPage = Math.max(1, Number(page) || 1);
  const parsedLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const skip = (parsedPage - 1) * parsedLimit;

  const orderField = ALLOWED_SORT_FIELDS.has(String(sortBy)) ? String(sortBy) : 'createdAt';
  const orderDirection = sortOrder === 'asc' ? 'asc' : 'desc';

  const properties = await prisma.property.findMany({
    where: whereConditions,
    skip,
    take: parsedLimit,
    orderBy: { [orderField]: orderDirection },
    include: {
      category: true,
      landlord: {
        select: { id: true, name: true, email: true, phone: true, whatsapp: true, profile: true },
      },
      reviews: { select: { rating: true } },
    },
  });

  const propertiesWithRatings = properties.map((property) => {
    let averageRating = null;
    if (property.reviews && property.reviews.length > 0) {
      const sum = property.reviews.reduce((acc, curr) => acc + curr.rating, 0);
      averageRating = sum / property.reviews.length;
    }
    const { reviews, ...rest } = property;
    return { ...rest, averageRating };
  });

  await cacheSet(cacheKey, propertiesWithRatings, PROPERTY_LIST_TTL_SECONDS);
  return propertiesWithRatings;
};

const getPropertyById = async (id: string) => {
  const result = await prisma.property.findUnique({
    where: { id },
    include: {
      category: true,
      landlord: {
        select: { id: true, name: true, email: true, phone: true, whatsapp: true, profile: true },
      },
      reviews: true,
    },
  });
  return result;
};

const updateProperty = async (id: string, payload: any, actor: ActorContext) => {
  await assertPropertyOwnership(id, actor);

  const { categoryId, ...propertyData } = payload;
  const updateData: any = { ...propertyData };

  if (categoryId) {
    updateData.category = {
      connect: { id: categoryId },
    };
  }

  const result = await prisma.property.update({
    where: { id },
    data: updateData,
  });

  await cacheInvalidatePattern(`${PROPERTY_LIST_CACHE_PREFIX}*`);
  return result;
};

const deleteProperty = async (id: string, actor: ActorContext) => {
  await assertPropertyOwnership(id, actor);

  const deleted = await prisma.$transaction(async (tx) => {
    const rentalRequests = await tx.rentalRequest.findMany({
      where: { propertyId: id },
      select: { id: true },
    });

    const requestIds = rentalRequests.map((req) => req.id);

    if (requestIds.length > 0) {
      await tx.payment.deleteMany({
        where: { rentalRequestId: { in: requestIds } },
      });
    }

    await tx.review.deleteMany({ where: { propertyId: id } });
    await tx.tourRequest.deleteMany({ where: { propertyId: id } });
    await tx.rentalRequest.deleteMany({ where: { propertyId: id } });

    return await tx.property.delete({
      where: { id },
    });
  });

  await cacheInvalidatePattern(`${PROPERTY_LIST_CACHE_PREFIX}*`);
  return deleted;
};

export const PropertyService = {
  createProperty,
  getAllProperties,
  getPropertyById,
  updateProperty,
  deleteProperty,
};
