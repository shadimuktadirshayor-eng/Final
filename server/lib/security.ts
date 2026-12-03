import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { users } from '../../src/db/schema.ts';

const COOKIE_NAME = 'srms_session';

export const ADMIN_WORKSPACE_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'HR_MANAGER',
  'STAFF_MANAGER',
] as const;

export const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  SUPER_ADMIN: [
    'manage_staff',
    'manage_reporters',
    'manage_attendance',
    'manage_leave',
    'manage_departments',
    'manage_users',
    'manage_settings',
    'view_audit_logs',
  ],
  ADMIN: [
    'manage_staff',
    'manage_reporters',
    'manage_attendance',
    'manage_leave',
    'manage_departments',
    'manage_users',
    'manage_settings',
    'view_audit_logs',
  ],
  HR_MANAGER: [
    'manage_staff',
    'manage_reporters',
    'manage_attendance',
    'manage_leave',
    'manage_departments',
  ],
  STAFF_MANAGER: [
    'manage_staff',
    'manage_reporters',
    'manage_attendance',
    'manage_leave',
  ],
  STAFF: [],
  REPORTER: [],
};

let fallbackEphemeralSecret: string | null = null;
function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  if (process.env.SQL_PASSWORD) {
    return crypto
      .createHash('sha256')
      .update(`srms-session-key::${process.env.SQL_PASSWORD}`)
      .digest('hex');
  }
  if (process.env.DATABASE_URL) {
    return crypto
      .createHash('sha256')
      .update(`srms-session-key::${process.env.DATABASE_URL}`)
      .digest('hex');
  }
  if (!fallbackEphemeralSecret) {
    fallbackEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return fallbackEphemeralSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface SessionTokenPayload {
  userId: number;
  sv: number;
  exp: number;
}

export function signSessionToken(userId: number, sessionVersion: number): string {
  const payload: SessionTokenPayload = {
    userId,
    sv: sessionVersion,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as SessionTokenPayload;
    if (!parsed.userId || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isRequestHttps(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.header('x-forwarded-proto');
  return Boolean(proto && proto.split(',')[0].trim() === 'https');
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isRequestHttps(req);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: secure ? 'none' : 'lax',
    secure,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isRequestHttps(req);
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: secure ? 'none' : 'lax',
    secure,
    path: '/',
  });
}

export function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.header('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.[COOKIE_NAME];
  return typeof cookieToken === 'string' && cookieToken.length > 0
    ? cookieToken
    : null;
}

export interface AuthenticatedUser {
  id: number;
  email: string;
  fullName: string;
  role: string;
  permissions: string[];
  sessionVersion: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractTokenFromRequest(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Invalid or expired session' });
      return;
    }

    const found = await db
      .select()
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);
    const user = found[0];
    if (!user || !user.isActive || user.sessionVersion !== payload.sv) {
      res.status(401).json({ error: 'Session revoked or account disabled' });
      return;
    }

    const effectivePermissions =
      Array.isArray(user.permissions) && user.permissions.length > 0
        ? user.permissions
        : ROLE_DEFAULT_PERMISSIONS[user.role] || [];

    req.authUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      permissions: effectivePermissions,
      sessionVersion: user.sessionVersion,
    };
    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    res.status(500).json({ error: 'Internal authentication error' });
  }
}

export function requireRoles(...roles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Insufficient role permissions' });
      return;
    }
    next();
  };
}

export function requirePermission(permission: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (req.authUser.role === 'SUPER_ADMIN') {
      next();
      return;
    }
    if (!req.authUser.permissions.includes(permission)) {
      res.status(403).json({ error: `Missing permission: ${permission}` });
      return;
    }
    next();
  };
}

export function requireCsrfHeader(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  if (req.header('authorization')?.toLowerCase().startsWith('bearer ')) {
    next();
    return;
  }
  const hasCookie = Boolean(req.cookies?.[COOKIE_NAME]);
  if (hasCookie && req.header('x-requested-with') !== 'XMLHttpRequest') {
    res.status(403).json({ error: 'Invalid CSRF header' });
    return;
  }
  next();
}

export function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (entry.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
      return;
    }
    entry.count += 1;
    next();
  };
}

export function parsePositiveInt(raw: unknown): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

export function sanitizeSlug(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
  return `${cleaned || 'item'}-${crypto.randomBytes(3).toString('hex')}`;
}

export function isSafeUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('/src/assets/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.length >= 12 &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}
