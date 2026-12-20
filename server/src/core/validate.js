import { badRequest } from './errors.js';

export function str(value, field, { min = 0, max = 500, optional = false, trim = true, pattern } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return null;
    if (min > 0) throw badRequest(`${field} is required.`);
    return '';
  }
  if (typeof value !== 'string') throw badRequest(`${field} must be text.`);
  const v = trim ? value.trim() : value;
  if (v.length < min) throw badRequest(`${field} must be at least ${min} characters.`);
  if (v.length > max) throw badRequest(`${field} must be at most ${max} characters.`);
  if (pattern && !pattern.test(v)) throw badRequest(`${field} has an invalid format.`);
  return v;
}

export function int(value, field, { min = -Infinity, max = Infinity, optional = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return null;
    throw badRequest(`${field} is required.`);
  }
  const n = Number(value);
  if (!Number.isInteger(n)) throw badRequest(`${field} must be a whole number.`);
  if (n < min || n > max) throw badRequest(`${field} must be between ${min} and ${max}.`);
  return n;
}

export function oneOf(value, field, options, { optional = false } = {}) {
  if ((value === undefined || value === null || value === '') && optional) return null;
  if (!options.includes(value)) throw badRequest(`${field} must be one of: ${options.join(', ')}.`);
  return value;
}

export const bool = (v) => v === true || v === 1 || v === '1' || v === 'true';
