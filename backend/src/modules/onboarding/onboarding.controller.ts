import type { RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import * as service from './onboarding.service';

export const getDefaultSections: RequestHandler = async (_req, res) => {
  const sections = await service.listDefaultClassSections();
  res.json({ items: sections });
};

export const signupStudent: RequestHandler = async (req, res) => {
  const result = await service.registerStudent(req.body);
  res.status(201).json(result);
};

export const verifySignupOtp: RequestHandler = async (req, res) => {
  const result = await service.verifyStudentSignupOtp(req.body.email, req.body.code);
  res.json(result);
};

export const listUsers: RequestHandler = async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const items = await service.listUsers(req.actor!, status);
  res.json({ items });
};

export const inviteUser: RequestHandler = async (req, res) => {
  const created = await service.inviteSingleUser(req.actor!, req.body);
  res.status(201).json({ item: created });
};

export const importCsv: RequestHandler = async (req, res) => {
  const result = await service.bulkImportCsv(req.actor!, req.body);
  res.status(201).json(result);
};

export const decidePending: RequestHandler = async (req, res) => {
  const idCheck = z.string().uuid().safeParse(req.params.membershipId);
  if (!idCheck.success) throw AppError.badRequest('Invalid membership ID');
  const result = await service.decidePendingStudent(
    req.actor!,
    idCheck.data,
    req.body.decision,
    req.body.note,
  );
  res.json({ item: result });
};
