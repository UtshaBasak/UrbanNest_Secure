import mongoose from 'mongoose';

/**
 * True only for a 24-character hex ObjectId string (or an ObjectId instance).
 * Rejects objects such as { "$ne": null } so request values can't smuggle
 * query operators into Mongo filters.
 */
export const isValidId = (value) =>
  (typeof value === 'string' && /^[a-f\d]{24}$/i.test(value)) ||
  value instanceof mongoose.Types.ObjectId;

/**
 * Route middleware: responds 400 unless every named route param is a valid id.
 * Usage: router.get('/:id', validateIds('id'), handler)
 */
export const validateIds = (...params) => (req, res, next) => {
  for (const p of params) {
    if (!isValidId(req.params[p])) {
      return res.status(400).json({ message: `Invalid ${p}` });
    }
  }
  next();
};

/**
 * Parses ?page= and ?limit= into safe positive integers.
 */
export const parsePagination = (query, { defaultLimit = 10, maxLimit = 100 } = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
};

/**
 * Middleware: responds 400 if one of the named body fields is present but not a
 * string. Missing fields are left to the route, which has its own message.
 */
export const requireStrings = (...fields) => (req, res, next) => {
  const wrong = fields.find((field) => req.body?.[field] !== undefined && typeof req.body[field] !== 'string');
  if (wrong) return res.status(400).json({ message: `${wrong} must be text` });
  next();
};

/** True when a unique index refused a document because it exists already. */
export const isDuplicateError = (error) => error?.code === 11000;

/** Returns the value only if it is a string (query params can arrive as arrays). */
export const asString = (value, fallback = '') => (typeof value === 'string' ? value : fallback);

/**
 * Linear-time shape check for exactly one bare address (local@domain.tld).
 * Characters that mail software reads as a list, group, comment or display name
 * are refused, so "a,b@example.com" cannot reach several people.
 * Avoids backtracking regexes such as /^\S+@\S+\.\S+$/, which are slow on
 * crafted input.
 */
export const isEmailLike = (value) => {
  if (typeof value !== 'string' || value.length > 254 || /[\s,;:<>()[\]"\\]/.test(value)) return false;
  const at = value.indexOf('@');
  if (at < 1 || at !== value.lastIndexOf('@')) return false;
  const domain = value.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  return dot > 0 && dot < domain.length - 1;
};
