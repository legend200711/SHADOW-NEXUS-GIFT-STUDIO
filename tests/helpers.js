// Test helpers: boot an isolated studio server on a throwaway database.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/index.js';

export function tempDir(name = 'snx-test') {
  return fs.mkdtempSync(path.join(os.tmpdir(), `${name}-`));
}

export async function boot({ dir = tempDir(), port = 0, ...overrides } = {}) {
  // Pin development mode unless a test asks otherwise, so a developer's .env can't change test behaviour.
  const srv = await startServer({ port, host: '127.0.0.1', dbPath: path.join(dir, 'studio.db'), uploadDir: path.join(dir, 'uploads'), quiet: true, publicMode: false, allowRegistration: true, ...overrides });
  const base = `http://127.0.0.1:${srv.port}`;
  return { ...srv, dir, base, client: (token) => client(base, token) };
}

export function client(base, token) {
  const req = async (method, p, body, { raw = false } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(base + '/api' + p, { method, headers, body: payload });
    if (raw) return res;
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ...data };
  };
  return {
    token,
    get: (p) => req('GET', p), post: (p, b = {}) => req('POST', p, b), put: (p, b = {}) => req('PUT', p, b),
    patch: (p, b = {}) => req('PATCH', p, b), del: (p) => req('DELETE', p), raw: req,
  };
}

export async function login(base, username, password = 'nexus123') {
  const r = await client(base).post('/auth/login', { username, password });
  if (r.status !== 200) throw new Error(`login ${username} failed: ${r.status} ${JSON.stringify(r.error)}`);
  return { ...client(base, r.token), user: r.user };
}

export const key = () => `test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
