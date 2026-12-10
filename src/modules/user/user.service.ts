import { Role } from '@prisma/client';
import httpStatus from 'http-status';
import bcrypt from 'bcrypt';
import { prisma } from '../../lib/prisma';

const getProfile = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { profile: true },
  });

  if (!user) {
    throw Object.assign(new Error('User not found!'), { statusCode: httpStatus.NOT_FOUND });
  }

  const { password, ...userWithoutPassword } = user;
  return userWithoutPassword;
};

const getAdminInfo = async () => {
  const configuredEmail = process.env.ADMIN_SUPPORT_EMAIL?.trim();
  const admin = await prisma.user.findFirst({
    where: configuredEmail
      ? { role: Role.ADMIN, email: configuredEmail }
      : { role: Role.ADMIN },
    include: { profile: true },
  });

  if (!admin) {
    throw Object.assign(new Error('Admin not found!'), { statusCode: httpStatus.NOT_FOUND });
  }

  const { password, ...adminWithoutPassword } = admin;
  return adminWithoutPassword;
};

const updateProfile = async (userId: string, payload: any) => {
  const { name, phone, whatsapp, password, bio, photo, address, emailSupportText, phoneSupportText } = payload;
  const userUpdateData: any = {};

  if (name) userUpdateData.name = name;
  if (phone !== undefined) userUpdateData.phone = phone;
  if (whatsapp !== undefined) userUpdateData.whatsapp = whatsapp;

  if (password) {
    userUpdateData.password = await bcrypt.hash(password, 12);
  }

  if (Object.keys(userUpdateData).length > 0) {
    await prisma.user.update({
      where: { id: userId },
      data: userUpdateData,
    });
  }

  if (
    bio !== undefined ||
    photo !== undefined ||
    address !== undefined ||
    emailSupportText !== undefined ||
    phoneSupportText !== undefined
  ) {
    await prisma.profile.upsert({
      where: { userId },
      update: {
        ...(bio !== undefined && { bio }),
        ...(photo !== undefined && { photo }),
        ...(address !== undefined && { address }),
        ...(emailSupportText !== undefined && { emailSupportText }),
        ...(phoneSupportText !== undefined && { phoneSupportText }),
      },
      create: {
        userId,
        bio: bio || null,
        photo: photo || null,
        address: address || null,
        emailSupportText: emailSupportText || null,
        phoneSupportText: phoneSupportText || null,
      },
    });
  }

  const updatedUser = await prisma.user.findUnique({
    where: { id: userId },
    include: { profile: true },
  });

  if (!updatedUser) {
    throw Object.assign(new Error('Update failed'), { statusCode: httpStatus.NOT_FOUND });
  }

  const { password: _, ...userWithoutPassword } = updatedUser;
  return userWithoutPassword;
};

export const UserService = { getProfile, getAdminInfo, updateProfile };
