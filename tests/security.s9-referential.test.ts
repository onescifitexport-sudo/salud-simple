import { readFileSync } from "node:fs";
import { join } from "node:path";
import mysql, { type Connection, type RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const migration = read("drizzle/0002_s9_referential_integrity.sql");
const journal = JSON.parse(read("drizzle/meta/_journal.json")) as {
  entries: { tag: string }[];
};
const snapshot = JSON.parse(read("drizzle/meta/0002_snapshot.json")) as {
  tables: Record<string, { columns: Record<string, { notNull: boolean }>; foreignKeys: Record<string, { onDelete?: string }> }>;
};

describe("S9: migración de integridad referencial", () => {
  it("declara ambas claves foráneas con ON DELETE CASCADE", () => {
    expect(migration).toContain("ALTER TABLE `auditLogs` ADD CONSTRAINT `auditLogs_userId_users_id_fk`");
    expect(migration).toContain("ALTER TABLE `userSyncStates` ADD CONSTRAINT `userSyncStates_userId_users_id_fk`");
    expect(migration.match(/ON DELETE cascade/g)).toHaveLength(2);
    expect(migration).toContain("REFERENCES `users`(`id`)");
  });

  it("no ejecuta limpieza destructiva ni elimina huérfanos automáticamente", () => {
    expect(migration).not.toMatch(/^\s*(DELETE|TRUNCATE|DROP)\b/im);
    expect(migration).not.toMatch(/UPDATE\s+`?auditLogs`?\s+SET\s+`?userId`?\s*=\s*NULL/i);
  });

  it("el journal incluye la migración 0002 y el snapshot conserva auditLogs.userId nullable", () => {
    expect(journal.entries.map((entry) => entry.tag)).toContain("0002_s9_referential_integrity");
    expect(snapshot.tables.auditLogs.columns.userId.notNull).toBe(false);
    expect(snapshot.tables.auditLogs.foreignKeys.auditLogs_userId_users_id_fk.onDelete).toBe("cascade");
    expect(snapshot.tables.userSyncStates.foreignKeys.userSyncStates_userId_users_id_fk.onDelete).toBe("cascade");
  });
});

const testDbUrl = process.env.TEST_DATABASE_URL;
let testDbName = "";
try {
  testDbName = testDbUrl ? new URL(testDbUrl).pathname.replace(/^\//, "") : "";
} catch {
  testDbName = "";
}
// Only ever touch a database whose name clearly says it is a test database.
const hasTestDb = Boolean(testDbUrl) && /test/i.test(testDbName);

describe.skipIf(!hasTestDb)("S9: integración MySQL de relaciones y cascadas", () => {
  let conn: Connection;
  const createdAnonymousAuditIds: number[] = [];

  beforeAll(async () => {
    conn = await mysql.createConnection({ uri: testDbUrl as string });
  });

  afterAll(async () => {
    if (conn) {
      for (const id of createdAnonymousAuditIds) {
        await conn.execute("DELETE FROM `auditLogs` WHERE `id` = ?", [id]);
      }
      await conn.end();
    }
  });

  it("tiene las dos FK instaladas con ON DELETE CASCADE", async () => {
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT CONSTRAINT_NAME, DELETE_RULE
         FROM information_schema.REFERENTIAL_CONSTRAINTS
        WHERE CONSTRAINT_SCHEMA = DATABASE()
          AND CONSTRAINT_NAME IN ('auditLogs_userId_users_id_fk', 'userSyncStates_userId_users_id_fk')`,
    );
    const rules = Object.fromEntries(rows.map((row) => [row.CONSTRAINT_NAME, row.DELETE_RULE]));
    expect(rules).toEqual({
      auditLogs_userId_users_id_fk: "CASCADE",
      userSyncStates_userId_users_id_fk: "CASCADE",
    });
  });

  it("rechaza filas con userId inexistente", async () => {
    await expect(
      conn.execute("INSERT INTO `userSyncStates` (`userId`, `payload`) VALUES (?, ?)", [2147483647, "{}"]),
    ).rejects.toThrow(/foreign key|constraint/i);
    await expect(
      conn.execute("INSERT INTO `auditLogs` (`userId`, `action`) VALUES (?, ?)", [2147483647, "s9.orphan"]),
    ).rejects.toThrow(/foreign key|constraint/i);
  });

  it("al borrar el usuario elimina su sync y su auditoría, pero conserva auditLogs con userId NULL", async () => {
    const tag = `s9-test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const [userResult] = await conn.execute(
      "INSERT INTO `users` (`openId`) VALUES (?)",
      [tag],
    );
    const userId = (userResult as { insertId: number }).insertId;

    try {
      await conn.execute("INSERT INTO `userSyncStates` (`userId`, `payload`) VALUES (?, ?)", [userId, "{}"]);
      await conn.execute("INSERT INTO `auditLogs` (`userId`, `action`) VALUES (?, ?)", [userId, "s9.linked"]);
      const [anonymousResult] = await conn.execute(
        "INSERT INTO `auditLogs` (`userId`, `action`) VALUES (NULL, ?)",
        ["s9.anonymous"],
      );
      const anonymousId = (anonymousResult as { insertId: number }).insertId;
      createdAnonymousAuditIds.push(anonymousId);

      await conn.execute("DELETE FROM `users` WHERE `id` = ?", [userId]);

      const [syncRows] = await conn.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS n FROM `userSyncStates` WHERE `userId` = ?",
        [userId],
      );
      const [linkedAuditRows] = await conn.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS n FROM `auditLogs` WHERE `userId` = ?",
        [userId],
      );
      const [anonymousRows] = await conn.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS n FROM `auditLogs` WHERE `id` = ? AND `userId` IS NULL",
        [anonymousId],
      );

      expect(Number(syncRows[0].n)).toBe(0);
      expect(Number(linkedAuditRows[0].n)).toBe(0);
      expect(Number(anonymousRows[0].n)).toBe(1);
    } finally {
      await conn.execute("DELETE FROM `users` WHERE `id` = ?", [userId]);
    }
  });
});
