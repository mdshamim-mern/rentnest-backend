import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { uploadBufferToCloudinary } from '../../utils/cloudinary';
import { PropertyService } from './property.service';

const parsePropertyData = (data: Record<string, unknown>) => {
  const parsedData: Record<string, unknown> = { ...data };
  const numericFields = [
    'price',
    'floorArea',
    'bedrooms',
    'bathrooms',
    'balcony',
    'serviceCharge',
    'lat',
    'lng',
  ];

  numericFields.forEach((field) => {
    if (parsedData[field] !== undefined && parsedData[field] !== null && parsedData[field] !== '') {
      parsedData[field] = Number(parsedData[field]);
    }
  });

  if (typeof parsedData.rentNegotiable === 'string') {
    parsedData.rentNegotiable = parsedData.rentNegotiable === 'true';
  }

  if (typeof parsedData.isAvailable === 'string') {
    parsedData.isAvailable = parsedData.isAvailable === 'true';
  }

  return parsedData;
};

const getActor = (req: Request) => {
  const user = (req as Request & { user?: { userId?: string; id?: string; role?: string } }).user;
  return {
    id: String(user?.userId || user?.id || ''),
    role: String(user?.role || ''),
  };
};

const createProperty = catchAsync(async (req: Request, res: Response) => {
  const actor = getActor(req);
  const parsedBody = parsePropertyData(req.body);

  if (req.files && Array.isArray(req.files)) {
    const files = req.files as Express.Multer.File[];
    const mainImageFile = files.find((f) => f.fieldname === 'image');
    const additionalImageFiles = files.filter((f) => f.fieldname === 'images');

    if (mainImageFile) {
      const uploaded = await uploadBufferToCloudinary(mainImageFile.buffer, 'rentnest/properties');
      parsedBody.image = uploaded.secure_url;
    }

    if (additionalImageFiles.length > 0) {
      const uploadedList = await Promise.all(
        additionalImageFiles.map((file) =>
          uploadBufferToCloudinary(file.buffer, 'rentnest/properties')
        )
      );
      parsedBody.images = uploadedList.map((item) => item.secure_url);
    }
  }

  const result = await PropertyService.createProperty(actor.id, parsedBody);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Property created successfully',
    data: result,
  });
});

const getAllProperties = catchAsync(async (req: Request, res: Response) => {
  const queryParams = { ...req.query };

  const result = await PropertyService.getAllProperties(queryParams);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Properties retrieved successfully',
    data: result,
  });
});

const getPropertyById = catchAsync(async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const result = await PropertyService.getPropertyById(id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Property retrieved successfully',
    data: result,
  });
});

const updateProperty = catchAsync(async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const actor = getActor(req);
  const parsedBody = parsePropertyData(req.body);

  if (req.files && Array.isArray(req.files)) {
    const files = req.files as Express.Multer.File[];
    const mainImageFile = files.find((f) => f.fieldname === 'image');
    const additionalImageFiles = files.filter((f) => f.fieldname === 'images');

    if (mainImageFile) {
      const uploaded = await uploadBufferToCloudinary(mainImageFile.buffer, 'rentnest/properties');
      parsedBody.image = uploaded.secure_url;
    }

    if (additionalImageFiles.length > 0) {
      const uploadedList = await Promise.all(
        additionalImageFiles.map((file) =>
          uploadBufferToCloudinary(file.buffer, 'rentnest/properties')
        )
      );
      const uploadedUrls = uploadedList.map((item) => item.secure_url);
      const existingImages = Array.isArray(parsedBody.images)
        ? parsedBody.images.filter(
            (url): url is string => typeof url === 'string' && url.trim().length > 0
          )
        : typeof parsedBody.images === 'string' && parsedBody.images.trim().length > 0
        ? [parsedBody.images.trim()]
        : [];

      parsedBody.images = Array.from(new Set([...existingImages, ...uploadedUrls]));
    }
  }

  const result = await PropertyService.updateProperty(id, parsedBody, actor);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Property updated successfully',
    data: result,
  });
});

const deleteProperty = catchAsync(async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const actor = getActor(req);
  const result = await PropertyService.deleteProperty(id, actor);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Property deleted successfully',
    data: result,
  });
});

export const PropertyController = {
  createProperty,
  getAllProperties,
  getPropertyById,
  updateProperty,
  deleteProperty,
};
