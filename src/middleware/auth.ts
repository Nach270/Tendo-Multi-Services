import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { count, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { utilisateurs } from '../db/schema.ts';

export type Role = 'proprietaire' | 'administrateur' | 'equipe' | 'lecteur';

export interface AuthUserRecord {
  id: number;
  uid: string;
  email: string;
  nom: string;
  role: Role;
  actif: boolean;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  appUser?: AuthUserRecord;
}

const OWNER_EMAIL = (process.env['INITIAL_OWNER_EMAIL'] || '').trim().toLowerCase();

export async function syncAppUser(decoded: DecodedIdToken): Promise<AuthUserRecord> {
  const email = (decoded.email || '').trim().toLowerCase();
  const nom = (decoded.name || email.split('@')[0] || 'Utilisateur').trim();

  const existing = await db
    .select()
    .from(utilisateurs)
    .where(eq(utilisateurs.uid, decoded.uid))
    .limit(1);

  if (existing.length > 0) {
    const row = existing[0];
    return {
      id: row.id,
      uid: row.uid,
      email: row.email,
      nom: row.nom,
      role: row.role as Role,
      actif: row.actif,
    };
  }

  // First user ever (or matching INITIAL_OWNER_EMAIL) becomes proprietaire
  const [{ total }] = await db.select({ total: count() }).from(utilisateurs);
  const isOwner = Number(total) === 0 || (OWNER_EMAIL.length > 0 && email === OWNER_EMAIL);
  const role: Role = isOwner ? 'proprietaire' : 'lecteur';

  const inserted = await db
    .insert(utilisateurs)
    .values({
      uid: decoded.uid,
      email,
      nom,
      role,
      actif: true,
    })
    .onConflictDoUpdate({
      target: utilisateurs.uid,
      set: { email },
    })
    .returning();

  const row = inserted[0];
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    nom: row.nom,
    role: row.role as Role,
    actif: row.actif,
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Jeton d’authentification manquant.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    const appUser = await syncAppUser(decoded);
    if (!appUser.actif) {
      res.status(403).json({ error: 'Compte désactivé. Contactez le propriétaire.' });
      return;
    }
    req.appUser = appUser;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Session invalide ou expirée. Veuillez vous reconnecter.' });
  }
};

export function requireRole(...allowedRoles: Role[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const role = req.appUser?.role;
    if (!role || !allowedRoles.includes(role)) {
      res.status(403).json({
        error: 'Action refusée : droits insuffisants pour cette opération.',
      });
      return;
    }
    next();
  };
}
