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

  const conversationColumns = db.prepare('PRAGMA table_info(playground_conversations)').all() as { name: string }[];
  if (conversationColumns.length > 0 && !conversationColumns.some(column => column.name === 'user_id')) {
    db.prepare('ALTER TABLE playground_conversations ADD COLUMN user_id INTEGER REFERENCES users(id)').run();
  }
  // Existing transcripts remain attached to the original administrator.
  db.prepare("UPDATE playground_conversations SET user_id = (SELECT id FROM users ORDER BY id ASC LIMIT 1) WHERE user_id IS NULL").run();
  db.prepare('CREATE INDEX IF NOT EXISTS idx_playground_conversations_user_updated ON playground_conversations(user_id, updated_at_ms DESC)').run();
}

export function down(_db: Db): void {
  // SQLite cannot safely drop this column on all supported runtime versions.
  // The role column is intentionally retained to avoid destructive rollback.
}
