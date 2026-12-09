import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { db } from './db.ts';

export interface AuthenticatedUser {
  id: number;
  full_name: string;
  email: string;
  role: 'citizen' | 'admin';
  created_at: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  sessionToken?: string;
}

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Please enter a valid email address').max(180),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must contain at least one letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    confirm_password: z.string(),
    accepted_terms: z.literal(true, {
      message: 'You must accept the terms and conditions to register',
    }),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  });

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const profileSchema = z.object({
  mobile_number: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  age: z.coerce.number().int().min(14, 'Age must be at least 14').max(100, 'Age must be 100 or below'),
  gender: z.enum(['Female', 'Male', 'Other', 'Prefer not to say']),
  district: z.string().trim().min(2, 'District is required').max(100),
  occupation: z.string().trim().min(2, 'Occupation is required').max(140),
  annual_family_income: z.coerce
    .number()
    .min(0, 'Annual family income cannot be negative')
    .max(500000000),
  category: z.enum(['General', 'OBC', 'SC', 'ST', 'EWS', 'Minority', 'Other']),
  is_pwd: z.boolean().default(false),
  is_artisan: z.boolean().default(false),
  is_street_vendor: z.boolean().default(false),
});

const safeHttpUrlSchema = z
  .string()
  .trim()
  .min(8, 'Enter a valid official source URL')
  .max(500)
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Source URL must begin with https:// or http://');

export const adminSetupSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Admin name must be at least 2 characters').max(120),
    email: z.string().trim().email('Enter a valid admin email address').max(180),
    password: z
      .string()
      .min(8, 'Admin password must be at least 8 characters long')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must contain at least one letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    confirm_password: z.string(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  });

export const adminLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid admin email address'),
  password: z.string().min(1, 'Admin password is required'),
});

export const adminCreateSchemeSchema = z.object({
  scheme_code: z
    .string()
    .trim()
    .min(2, 'Scheme code is required')
    .max(60)
    .regex(/^[A-Za-z0-9_-]+$/, 'Scheme code may only contain letters, numbers, hyphens, and underscores'),
  scheme_name: z.string().trim().min(3, 'Scheme name is required').max(200),
  agency: z.string().trim().min(2, 'Government agency is required').max(160),
  level: z.enum(['Central', 'State']),
  state: z.string().trim().max(100).nullable().optional(),
  description: z.string().trim().min(15, 'Provide a clear scheme description (at least 15 characters)').max(2000),
  scheme_types: z.array(z.string().trim().min(1).max(80)).min(1, 'Select at least one scheme type'),
  eligible_categories: z.array(z.string().trim().min(1).max(80)).min(1, 'Select at least one eligible category'),
  gender: z.string().trim().max(40).nullable().optional(),
  min_age: z.coerce.number().int().min(0).max(100).nullable().optional(),
  max_age: z.coerce.number().int().min(0).max(100).nullable().optional(),
  max_family_income: z.coerce.number().min(0).max(500000000).nullable().optional(),
  min_loan: z.coerce.number().min(0).max(500000000).nullable().optional(),
  max_loan: z.coerce.number().min(0).max(500000000).nullable().optional(),
  interest: z.string().trim().max(180).nullable().optional(),
  repayment: z.string().trim().max(180).nullable().optional(),
  benefits: z.array(z.string().trim().min(2).max(300)).min(1, 'Add at least one scheme benefit'),
  eligibility_requirements: z
    .array(z.string().trim().min(2).max(300))
    .min(1, 'Add at least one eligibility requirement'),
  documents: z.array(z.string().trim().min(2).max(200)).min(1, 'Add at least one required document'),
  sources: z
    .array(
      z.object({
        label: z.string().trim().min(2, 'Source label is required').max(160),
        url: safeHttpUrlSchema,
      })
    )
    .min(1, 'Provide at least one official source link for verification'),
  available_through_private_lenders: z.boolean().nullable().optional(),
  verification: z.enum(['Official', 'Secondary', 'Needs Check']),
  notes: z.string().trim().max(600).nullable().optional(),
});

export const adminUpdateVerificationSchema = z.object({
  verification: z.enum(['Official', 'Secondary', 'Needs Check']),
  notes: z.string().trim().max(600).nullable().optional(),
});

export const adminCreatePartnerSchema = z.object({
  partner_name: z.string().trim().min(3, 'Channel partner name is required').max(180),
  partner_type: z.string().trim().min(2, 'Partner type is required').max(120),
  district: z.string().trim().min(2, 'District is required').max(100),
  taluk: z.string().trim().min(2, 'Taluk / town is required').max(100),
  address: z.string().trim().min(5, 'Full street address is required').max(320),
  contact_phone: z.string().trim().min(6, 'Contact phone is required').max(40),
  contact_email: z
    .string()
    .trim()
    .email('Enter a valid contact email')
    .max(160)
    .nullable()
    .optional()
    .or(z.literal('')),
  latitude: z.coerce.number().min(-90, 'Invalid latitude').max(90, 'Invalid latitude'),
  longitude: z.coerce.number().min(-180, 'Invalid longitude').max(180, 'Invalid longitude'),
  supported_schemes: z.string().trim().max(500).nullable().optional(),
  verified: z.boolean().default(true),
});

export const adminVerifyPartnerSchema = z.object({
  verified: z.boolean(),
});

export function constantTimeSecretMatch(input: string, expected: string): boolean {
  const inputHash = crypto.createHash('sha256').update(input, 'utf8').digest();
  const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(inputHash, expectedHash);
}

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) {
      resolve(false);
      return;
    }
    const keyBuf = Buffer.from(keyHex, 'hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else if (derivedKey.length !== keyBuf.length) resolve(false);
      else resolve(crypto.timingSafeEqual(derivedKey, keyBuf));
    });
  });
}

export function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    userId,
    expiresAt
  );
  return token;
}

export function deleteSession(token: string): void {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getUserByToken(token: string): AuthenticatedUser | null {
  const row = db
    .prepare(`
      SELECT u.id, u.full_name, u.email, u.role, u.created_at, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ?
    `)
    .get(token) as
    | {
        id: number;
        full_name: string;
        email: string;
        role: string;
        created_at: string;
        expires_at: string;
      }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    deleteSession(token);
    return null;
  }
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    role: row.role === 'admin' ? 'admin' : 'citizen',
    created_at: row.created_at,
  };
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const user = getUserByToken(token);
    if (user) {
      req.user = user;
      req.sessionToken = token;
    }
  }
  next();
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Administrator session expired or invalid.' });
    return;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required to access this resource.' });
    return;
  }
  req.user = user;
  req.sessionToken = token;
  next();
}
