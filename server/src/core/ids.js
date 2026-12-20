import crypto from 'node:crypto';
export const newId = (prefix) => `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
export const now = () => new Date().toISOString();
export const token = () => crypto.randomBytes(32).toString('base64url');
