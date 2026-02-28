import React, { createContext, useContext, useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { User, PermissionType, DEFAULT_ROLE_PERMISSIONS } from '../types';
import { verifyPassword, generateSessionToken, clearLoginAttempts, recordFailedAttempt, isLockedOut } from '../utils/security';

// ── What we actually persist in localStorage (NO passwordHash, NO salt) ──────
interface SessionInfo {
  userId: number;
  username: string;
  role: string;
  token: string; // opaque 32-byte hex token, validated against DB on load
}

interface AuthContextType {
  user: User | null;
  login: (username: string, password: string) => Promise<{ ok: boolean; error?: string; lockoutMs?: number }>;
  logout: () => void;
  isLoading: boolean;
  checkPermission: (permission: PermissionType) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const permissionConfigs = useLiveQuery(() => db.appConfig.where('key').startsWith('perm:').toArray());

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const raw = localStorage.getItem('gst_nexus_session');
        if (raw) {
          const session: SessionInfo = JSON.parse(raw);
          // Re-fetch user from DB and verify token still matches
          const dbUser = await db.users.get(session.userId);
          if (
            dbUser &&
            dbUser.isActive &&
            dbUser.username === session.username &&
            session.token === localStorage.getItem(`gst_nexus_tok_${session.userId}`)
          ) {
            setUser(dbUser);
          } else {
            // Session invalid — clear it
            localStorage.removeItem('gst_nexus_session');
          }
        }
      } catch {
        localStorage.removeItem('gst_nexus_session');
      }
      setIsLoading(false);
    };
    restoreSession();
  }, []);

  const login = async (username: string, password: string) => {
    // Check lockout first
    const lockCheck = isLockedOut(username);
    if (lockCheck.locked) {
      return { ok: false, error: 'Account temporarily locked. Too many failed attempts.', lockoutMs: lockCheck.remainingMs };
    }

    const foundUser = await db.users.where('username').equals(username).first();

    if (!foundUser || !foundUser.isActive) {
      const result = recordFailedAttempt(username);
      return { ok: false, error: 'Invalid username or password', lockoutMs: result.locked ? result.remainingMs : undefined };
    }

    // If the user has no salt (pre-migration plaintext account) — reject and force rehash on next seed
    if (!foundUser.salt) {
      return { ok: false, error: 'Account requires password reset. Contact admin.' };
    }

    const valid = await verifyPassword(password, foundUser.salt, foundUser.passwordHash);
    if (!valid) {
      const result = recordFailedAttempt(username);
      await db.auditLogs.add({
        entityType: 'Auth', entityId: foundUser.id || 0,
        action: 'Update', timestamp: new Date().toISOString(),
        user: username, details: 'Failed login attempt'
      });
      return { ok: false, error: 'Invalid username or password', lockoutMs: result.locked ? result.remainingMs : undefined };
    }

    // Success — generate session token
    clearLoginAttempts(username);
    const token = generateSessionToken();
    const session: SessionInfo = {
      userId: foundUser.id!,
      username: foundUser.username,
      role: foundUser.role,
      token,
    };

    // Store session info (no passwordHash/salt) and token separately
    localStorage.setItem('gst_nexus_session', JSON.stringify(session));
    localStorage.setItem(`gst_nexus_tok_${foundUser.id}`, token);

    setUser(foundUser);

    await db.auditLogs.add({
      entityType: 'Auth', entityId: foundUser.id || 0,
      action: 'Login', timestamp: new Date().toISOString(),
      user: foundUser.username, details: 'User logged in successfully'
    });

    return { ok: true };
  };

  const logout = () => {
    if (user?.id) {
      localStorage.removeItem(`gst_nexus_tok_${user.id}`);
    }
    localStorage.removeItem('gst_nexus_session');
    setUser(null);
  };

  const checkPermission = (permission: PermissionType): boolean => {
    if (!user) return false;
    if (permissionConfigs && permissionConfigs.length > 0) {
      const roleConfig = permissionConfigs.find(c => c.key === `perm:${user.role}`);
      if (roleConfig) return roleConfig.value.includes(permission);
    }
    const defaults = DEFAULT_ROLE_PERMISSIONS[user.role];
    return defaults ? defaults.includes(permission) : false;
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isLoading, checkPermission }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};