import { Request, Response } from 'express';
import { Role } from '@prisma/client';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { UserService } from './user.service';

const getActor = (req: Request) => {
  const user = (req as any).user;
  return {
    id: String(user?.userId || user?.id || ''),
    role: user?.role as string | undefined,
  };
};

const getProfile = catchAsync(async (req: Request, res: Response) => {
  const userId = String(req.params.userId);
  const actor = getActor(req);

  if (actor.role !== Role.ADMIN && actor.id !== userId) {
    return sendResponse(res, {
      statusCode: httpStatus.FORBIDDEN,
      success: false,
      message: 'Forbidden: you can only access your own profile',
      data: null,
    });
  }

  const result = await UserService.getProfile(userId);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User profile retrieved successfully',
    data: result,
  });
});

const getAdminInfo = catchAsync(async (req: Request, res: Response) => {
  const result = await UserService.getAdminInfo();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Admin info retrieved successfully',
    data: result,
  });
});

const updateProfile = catchAsync(async (req: Request, res: Response) => {
  const userId = String(req.params.userId);
  const actor = getActor(req);

  if (actor.role !== Role.ADMIN && actor.id !== userId) {
    return sendResponse(res, {
      statusCode: httpStatus.FORBIDDEN,
      success: false,
      message: 'Forbidden: you can only update your own profile',
      data: null,
    });
  }

  const result = await UserService.updateProfile(userId, req.body);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User profile updated successfully',
    data: result,
  });
});

export const UserController = { getProfile, getAdminInfo, updateProfile };
