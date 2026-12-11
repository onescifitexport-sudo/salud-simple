import { desc, eq, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { auditLogs, InsertUser, users, userSyncStates } from "../drizzle/schema";
import { evaluateSyncSave } from "../lib/salud/sync-utils";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch {
      console.warn("[Database] Failed to connect");
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user");
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export type SyncSaveResult =
  | { status: "saved"; version: number }
  | { status: "conflict"; version: number }
  | { status: "unavailable" };

export async function getUserSyncState(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(userSyncStates)
    .where(eq(userSyncStates.userId, userId))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Optimistic-concurrency save: `baseVersion` must match the stored version
 * (0 means "I expect nothing stored yet"), otherwise another device saved in
 * the meantime and the caller must pull first instead of overwriting.
 */
export async function saveUserSyncState(
  userId: number,
  payload: string,
  baseVersion: number,
): Promise<SyncSaveResult> {
  const db = await getDb();
  if (!db) return { status: "unavailable" };

  const current = await getUserSyncState(userId);
  const evaluated = evaluateSyncSave(current?.version ?? null, baseVersion);
  if (evaluated.decision === "conflict") {
    return { status: "conflict", version: evaluated.version };
  }

  const nextVersion = evaluated.version;
  if (current) {
    await db
      .update(userSyncStates)
      .set({ payload, version: nextVersion })
      .where(eq(userSyncStates.userId, userId));
  } else {
    await db.insert(userSyncStates).values({ userId, payload, version: nextVersion });
  }
  return { status: "saved", version: nextVersion };
}

/**
 * Revoke all outstanding sessions for a user: bump the session version so
 * every token issued earlier (web cookie and mobile Bearer alike) fails
 * validation on its next request. Best-effort like the audit log.
 */
export async function bumpUserSessionVersion(userId: number) {
  try {
    const db = await getDb();
    if (!db) return;
    await db
      .update(users)
      .set({ sessionVersion: sql`sessionVersion + 1` })
      .where(eq(users.id, userId));
  } catch {
    console.warn("[Database] Failed to bump session version");
  }
}

/** Delete the user's server-side sync copy (privacy erasure). */
export async function deleteUserSyncState(userId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  await db.delete(userSyncStates).where(eq(userSyncStates.userId, userId));
  return true;
}

/** Best-effort audit write: never blocks or fails the audited action. */
export async function appendAuditLog(userId: number | null, action: string, meta?: string) {
  try {
    const db = await getDb();
    if (!db) return;
    await db.insert(auditLogs).values({ userId, action, meta: meta ?? null });
    // Retention: audit rows older than a year are pruned opportunistically.
    const cutoff = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
    await db.delete(auditLogs).where(lt(auditLogs.createdAt, cutoff));
  } catch {
    console.warn("[Database] Failed to append audit log");
  }
}

export async function listAuditLogs(limit: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(limit);
}
