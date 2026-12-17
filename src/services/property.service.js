/**
 * Business rules for properties, shared by the mobile (dealer) and admin controllers:
 * validation, value coercion, which fields each role may change, and media filtering.
 */
const repo = require('../repositories/properties.repo');
const media = require('../providers/media');
const { toBool, toNumber, toInt, toJsonArray } = require('../utils/helpers');

const AMENITY_FIELDS = ['amenities_main', 'amenities_rooms', 'amenities_community', 'amenities_healthcare', 'amenities_business'];

/** Fields a dealer may change. */
const DEALER_UPDATABLE = [
  'title', 'description', 'property_type', 'amount_type', 'negotiable', 'status', 'city', 'area', 'address',
  'size', 'size_unit', 'price', 'bedrooms', 'bathrooms', 'requirements', 'is_private', ...AMENITY_FIELDS,
];
/** Extra fields only an admin may change. */
const ADMIN_UPDATABLE = [...DEALER_UPDATABLE, 'dealer_name', 'approval', 'rejection_reason', 'is_active', 'is_featured'];
const APPROVALS = ['pending', 'approved', 'rejected'];

function coerce(key, val) {
  if (['negotiable', 'is_private', 'is_active', 'is_featured'].includes(key)) return toBool(val) ? 1 : 0;
  if (['size', 'price'].includes(key)) return toNumber(val);
  if (['bedrooms', 'bathrooms'].includes(key)) return toInt(val);
  if (AMENITY_FIELDS.includes(key)) return JSON.stringify(toJsonArray(val));
  if (val === '' || val === undefined) return null;
  return typeof val === 'string' ? val.trim() : val;
}

/** Returns an errors object ({} when valid). */
function validate(body, { requireTitle }) {
  const errors = {};
  if (requireTitle || 'title' in body) {
    if (!body.title || String(body.title).trim() === '') errors.title = ['The title field is required.'];
    else if (String(body.title).length > 200) errors.title = ['The title may not be greater than 200 characters.'];
  }
  for (const k of ['price', 'size']) {
    if (k in body && body[k] !== '' && body[k] !== null) {
      const n = toNumber(body[k]);
      if (n === null || n < 0) errors[k] = [`The ${k} must be a positive number.`];
    }
  }
  for (const k of ['bedrooms', 'bathrooms']) {
    if (k in body && body[k] !== '' && body[k] !== null) {
      const n = toInt(body[k]);
      if (n === null || n < 0 || n > 99) errors[k] = [`The ${k} must be between 0 and 99.`];
    }
  }
  if ('approval' in body && !APPROVALS.includes(body.approval)) errors.approval = ['The approval must be pending, approved or rejected.'];
  return errors;
}

/** Keep only media hosted in our storage account. */
function filterMedia(images, video) {
  return {
    images: (Array.isArray(images) ? images : []).filter(media.isTrustedUrl),
    video: video && media.isTrustedUrl(video) ? video : null,
  };
}

/** Converts a request body to DB column values using a whitelist. */
function toRow(body, allowed) {
  const row = {};
  for (const key of allowed) if (key in body) row[key] = coerce(key, body[key]);
  return row;
}

/** Creates a listing. `dealerUid` + `dealerName` are set by the caller (never trusted from the dealer). */
function create({ dealerUid, dealerName, body, images, video, approval = 'approved' }) {
  return repo.insert({
    ...toRow(body, DEALER_UPDATABLE),
    dealer_firebase_uid: dealerUid,
    dealer_name: dealerName ?? null,
    title: String(body.title).trim(),
    images: JSON.stringify(images),
    video,
    approval,
    is_active: 1,
    is_featured: 0,
  });
}

const update = (id, body, allowed) => repo.update(id, toRow(body, allowed));

module.exports = { DEALER_UPDATABLE, ADMIN_UPDATABLE, validate, filterMedia, toRow, create, update };
