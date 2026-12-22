import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { SafeUser, UserAccount, UserRole } from './types.ts';

// Signing secret kept exclusively in server memory / process.env (never sent to client)
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// In-memory revocation set for logout invalidation
const revokedSessionIds = new Set<string>();

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(
  password: string,
  expectedHash: string | null,
  salt: string | null
): boolean {
  if (!expectedHash || !salt) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

export function toSafeUser(user: UserAccount): SafeUser {
  return {
    id: user.id,
    loginId: user.loginId,
    displayName: user.displayName,
    role: user.role,
    phone: user.phone,
    doctorId: user.doctorId,
    department: user.department,
    active: user.active !== false,
    permissions: user.permissions,
  };
}

interface TokenPayload {
  sid: string;
  sub: string;
  role: UserRole;
  doctorId?: string;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function issueSessionToken(user: UserAccount): { token: string; expiresAt: string } {
  const sid = crypto.randomBytes(12).toString('hex');
  const exp = Date.now() + SESSION_TTL_MS;
  const payload: TokenPayload = {
    sid,
    sub: user.id,
    role: user.role,
    doctorId: user.doctorId,
    exp,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const signature = signPayload(encoded);
  return {
    token: `${encoded}.${signature}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signPayload(encoded);
  const sigBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(encoded)) as TokenPayload;
    if (!payload.sid || !payload.sub || !payload.role || !payload.exp) return null;
    if (payload.exp < Date.now()) return null;
    if (revokedSessionIds.has(payload.sid)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  const payload = verifySessionToken(token);
  if (payload) {
    revokedSessionIds.add(payload.sid);
  }
}

export interface AuthenticatedRequest extends Request {
  user?: SafeUser;
  sessionToken?: string;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function createAuthMiddleware(getUserById: (id: string) => UserAccount | undefined) {
  function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    const account = getUserById(payload.sub);
    if (!account) {
      res.status(401).json({ error: 'Account not found. Please sign in again.' });
      return;
    }
    if (account.active === false) {
      res.status(403).json({
        error: 'This account has been deactivated by the clinic administrator.',
      });
      return;
    }
    if (account.role !== payload.role) {
      res.status(403).json({ error: 'Role mismatch. Please sign in again.' });
      return;
    }
    req.user = toSafeUser(account);
    req.sessionToken = token;
    next();
  }

  function requireRole(...allowedRoles: UserRole[]) {
    return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
      requireAuth(req, res, () => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
          res.status(403).json({
            error: 'Access denied. You do not have permission for this portal resource.',
          });
          return;
        }
        next();
      });
    };
  }

  return { requireAuth, requireRole };
}
