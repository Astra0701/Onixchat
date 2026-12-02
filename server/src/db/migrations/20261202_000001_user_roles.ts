import type { Db } from '../types.js';

/** Add account roles without rebuilding or discarding any existing account. */
export function up(db: Db): void {
  const columns = db.prepare('PRAGMA table_info(users)').all() as { name: string }[];
  if (!columns.some(column => column.name === 'role')) {
    db.prepare("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user'))").run();
  }
  // Preserve the existing first account as the administrator on upgraded installs.
  db.prepare("UPDATE users SET role = 'user'").run();
  db.prepare("UPDATE users SET role = 'admin' WHERE id = (SELECT id FROM users ORDER BY id ASC LIMIT 1)").run();
}

export function down(_db: Db): void {
  // SQLite cannot safely drop this column on all supported runtime versions.
  // The role column is intentionally retained to avoid destructive rollback.
}
