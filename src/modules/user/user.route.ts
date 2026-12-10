import express from 'express';
import { UserController } from './user.controller';
import { validateRequestMiddleware } from '../../middlewares/validateRequest';
import { UserValidation } from './user.validation';
import { auth } from '../../middlewares/auth';

const router = express.Router();

router.get('/admin-info', UserController.getAdminInfo);

router.get('/:userId', auth(), UserController.getProfile);

router.put(
  '/:userId',
  auth(),
  validateRequestMiddleware(UserValidation.updateProfileValidationSchema),
  UserController.updateProfile
);

export const UserRoutes = router;
