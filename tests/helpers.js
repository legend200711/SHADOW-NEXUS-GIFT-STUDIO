// Test helpers: boot an isolated studio server on a throwaway database.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { startServer } from '../server/index.js';

export function tempDir(name = 'snx-test') {
  return fs.mkdtempSync(path.join(os.tmpdir(), `${name}-`));
}

export async function boot({ dir = tempDir(), port = 0, ...overrides } = {}) {
  // Pin development mode unless a test asks otherwise, so a developer's .env can't change test behaviour.
  const srv = await startServer({ port, host: '127.0.0.1', dbPath: path.join(dir, 'studio.db'), uploadDir: path.join(dir, 'uploads'), assetDir: path.join(dir, 'assets'), quiet: true, publicMode: false, allowRegistration: true, ...overrides });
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

/** A real RGBA PNG of the given size (solid color) built in memory. */
export function png(w, h, [r, g, b, a] = [31, 107, 255, 255]) {
  const row = Buffer.alloc(1 + w * 4);
  for (let x = 0; x < w; x++) row.set([r, g, b, a], 1 + x * 4);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
