import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { RentalService } from './rental.service';

const getActor = (req: Request) => {
  const user = (req as any).user;
  return {
    id: String(user?.userId || user?.id || ''),
    role: String(user?.role || ''),
  };
};

const createRentalRequest = catchAsync(async (req: Request, res: Response) => {
  const actor = getActor(req);

  const result = await RentalService.createRentalRequest(actor.id, req.body);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Rental request created successfully',
    data: result,
  });
});

const getAllRentalRequests = catchAsync(async (_req: Request, res: Response) => {
  const result = await RentalService.getAllRentalRequests();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'All rental requests retrieved successfully',
    data: result,
  });
});

const getMyRentals = catchAsync(async (req: Request, res: Response) => {
  const actor = getActor(req);
  const result = await RentalService.getMyRentals(actor.id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'My rental requests retrieved successfully',
    data: result,
  });
});

const getRentalById = catchAsync(async (req: Request, res: Response) => {
  const actor = getActor(req);
  const id = req.params.id as string;
  const result = await RentalService.getRentalById(id, actor.id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Rental request details retrieved successfully',
    data: result,
  });
});

const updateRentalRequestStatus = catchAsync(async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const { status } = req.body;
  const actor = getActor(req);
  const result = await RentalService.updateRentalRequestStatus(id, status, actor);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Rental request status updated successfully',
    data: result,
  });
});

export const RentalController = {
  createRentalRequest,
  getAllRentalRequests,
  getMyRentals,
  getRentalById,
  updateRentalRequestStatus,
};
