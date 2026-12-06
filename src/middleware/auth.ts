import { Request, Response, NextFunction } from 'express';
import { eq, sql } from 'drizzle-orm';
import { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { photographerProfiles, users } from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';

export type UserRole = 'super_admin' | 'photographer' | 'customer' | 'support_admin';

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: string;
  preferredLang: string;
  avatarUrl: string | null;
}

export interface PhotographerTenant {
  id: number;
  userId: number;
  studioName: string;
  slug: string;
  phone: string | null;
  city: string | null;
  country: string | null;
  storageUsedBytes: number;
  storageLimitBytes: number;
  accountStatus: string;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  authUser?: AppUser;
  photographerTenant?: PhotographerTenant | null;
}

function getSuperAdminEmails(): Set<string> {
  const configured = (process.env.SUPER_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set(['abdirisaklab@gmail.com', ...configured]);
}

export async function syncFirebaseUserToDb(decoded: DecodedIdToken): Promise<AppUser> {
  try {
    await ensureSeeded();
    const email = (decoded.email || `${decoded.uid}@users.snapqr.local`).toLowerCase();
    const fullName = decoded.name || email.split('@')[0] || 'SnapQR User';

    // Check if an account already exists by uid or pre-provisioned email
    const existingByUid = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (existingByUid.length > 0) {
      return existingByUid[0] as AppUser;
    }

    const existingByEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existingByEmail.length > 0) {
      const updated = await db
        .update(users)
        .set({
          uid: decoded.uid,
          avatarUrl: existingByEmail[0].avatarUrl || decoded.picture || null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return updated[0] as AppUser;
    }

    const superAdmins = getSuperAdminEmails();
    const adminCountRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'super_admin'));

    const assignedRole: UserRole =
      superAdmins.has(email) || (adminCountRes[0]?.count ?? 0) === 0
        ? 'super_admin'
        : 'photographer';

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        fullName,
        role: assignedRole,
        status: 'active',
        preferredLang: 'en',
        avatarUrl: decoded.picture || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    const createdUser = inserted[0] as AppUser;

    // Auto-create photographer profile for newly registered photographers
    if (createdUser.role === 'photographer') {
      const baseSlug = fullName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'studio';
      await db
        .insert(photographerProfiles)
        .values({
          userId: createdUser.id,
          studioName: `${fullName} Studio`,
          slug: `${baseSlug}-${createdUser.id}`,
          storageLimitBytes: 10 * 1024 * 1024 * 1024,
          accountStatus: 'active',
        })
        .onConflictDoNothing();
    }

    return createdUser;
  } catch (error) {
    console.error('Failed to sync authenticated user:', error);
    throw new Error('Authentication synchronization failed.', { cause: error });
  }
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing bearer token' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty token' });
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;

    const dbUser = await syncFirebaseUserToDb(decodedToken);
    if (dbUser.status === 'suspended' && dbUser.role !== 'super_admin') {
      return res.status(403).json({
        error: 'Your account is suspended. Please contact SnapQR support or renew your subscription.',
      });
    }

    req.authUser = dbUser;

    // Resolve tenant profile strictly on server
    if (dbUser.role === 'photographer') {
      const profiles = await db
        .select()
        .from(photographerProfiles)
        .where(eq(photographerProfiles.userId, dbUser.id))
        .limit(1);
      req.photographerTenant = (profiles[0] as PhotographerTenant) || null;
    } else if (dbUser.role === 'super_admin') {
      const requestedTenantId = Number(req.headers['x-tenant-id'] || req.query.tenantId);
      if (Number.isInteger(requestedTenantId) && requestedTenantId > 0) {
        const profiles = await db
          .select()
          .from(photographerProfiles)
          .where(eq(photographerProfiles.id, requestedTenantId))
          .limit(1);
        req.photographerTenant = (profiles[0] as PhotographerTenant) || null;
      } else {
        const firstProfile = await db.select().from(photographerProfiles).limit(1);
        req.photographerTenant = (firstProfile[0] as PhotographerTenant) || null;
      }
    } else {
      req.photographerTenant = null;
    }

    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
  }
};

export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({
        error: `Forbidden: Requires one of [${allowedRoles.join(', ')}]`,
      });
    }
    next();
  };
};

export const requireTenant = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (req.authUser.role !== 'photographer' && req.authUser.role !== 'super_admin') {
    return res.status(403).json({ error: 'Forbidden: Photographer workspace access required' });
  }
  if (!req.photographerTenant) {
    return res.status(404).json({ error: 'Photographer tenant profile not found' });
  }
  next();
};
