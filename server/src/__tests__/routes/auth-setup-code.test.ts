import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import express, { type Express } from 'express';
import { authRouter } from '../../routes/auth.js';
import { initDb, getDb } from '../../db/index.js';

function appWithRemote(remoteAddr: string): Express {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.defineProperty(req, 'socket', { value: { remoteAddress: remoteAddr }, configurable: true });
    next();
  });
  app.use('/api/auth', authRouter);
  return app;
}

async function postSetup(app: Express, body: unknown) {
  const server = app.listen(0, '127.0.0.1');
  if (!server.listening) await new Promise<void>(resolve => server.once('listening', () => resolve()));
  const addr = server.address() as { port: number };
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    return { status: res.status, body: data };
  } finally {
    server.close();
  }
}

const CREDS = { email: 'admin@example.com', password: 'supersecret' };

describe('First account setup without a setup code', () => {
  beforeAll(() => {
    process.env.ENCRYPTION_KEY = '0'.repeat(64);
    initDb(':memory:');
  });

  beforeEach(() => {
    const db = getDb();
    db.prepare('DELETE FROM sessions').run();
    db.prepare('DELETE FROM users').run();
  });

  it('allows the first account to be created remotely without a setup code', async () => {
    const { status, body } = await postSetup(appWithRemote('203.0.113.7'), CREDS);
    expect(status).toBe(201);
    expect(typeof body.token).toBe('string');
    const user = getDb().prepare('SELECT role FROM users WHERE email = ?').get(CREDS.email) as { role: string };
    expect(user.role).toBe('admin');
  });

  it('does not require or validate a legacy setupCode field', async () => {
    const { status } = await postSetup(appWithRemote('203.0.113.7'), { ...CREDS, setupCode: 'NOT-A-REAL-CODE' });
    expect(status).toBe(201);
  });

  it('refuses to create another account through the first-run setup endpoint', async () => {
    expect((await postSetup(appWithRemote('127.0.0.1'), CREDS)).status).toBe(201);
    const { status, body } = await postSetup(appWithRemote('203.0.113.7'), { email: 'second@example.com', password: 'supersecret' });
    expect(status).toBe(409);
    expect(body.error.type).toBe('setup_complete');
  });
});
