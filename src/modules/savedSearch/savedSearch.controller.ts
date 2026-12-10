import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { SavedSearchService } from './savedSearch.service';

const getActor = (req: Request) => {
  const user = (req as any).user;
  return {
    id: String(user?.userId || user?.id || ''),
    role: String(user?.role || ''),
  };
};

const createSavedSearch = catchAsync(async (req: Request, res: Response) => {
  const actor = getActor(req);
  const payload = { ...req.body, userId: actor.id };

  const result = await SavedSearchService.createSavedSearchIntoDB(payload);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Search saved successfully',
    data: result,
  });
});

const getAllSavedSearches = catchAsync(async (req: Request, res: Response) => {
  const actor = getActor(req);

  const result = await SavedSearchService.getAllSavedSearchesFromDB(actor.id, actor.role);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Saved searches retrieved successfully',
    data: result,
  });
});

const deleteSavedSearch = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const targetId = Array.isArray(id) ? id[0] : String(id || '');
  const actor = getActor(req);

  const result = await SavedSearchService.deleteSavedSearchFromDB(targetId, actor.id, actor.role);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Saved search deleted successfully',
    data: result,
  });
});

export const SavedSearchController = {
  createSavedSearch,
  getAllSavedSearches,
  deleteSavedSearch,
};
