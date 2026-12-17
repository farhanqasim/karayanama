/**
 * src/providers/media.js – media storage (Cloudinary).
 *
 * Two upload paths:
 *  1. DIRECT (recommended): client asks for a signature, uploads straight to Cloudinary, then sends the URL.
 *     Needed on Vercel (4.5 MB request limit); also faster everywhere.
 *  2. THROUGH THE SERVER: multipart upload, handled by `uploadMiddleware` + `uploadBuffer`.
 *
 * To use another storage service, keep the same exported functions and change this file only.
 */
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const config = require('../config');

if (config.media.driver !== 'cloudinary') {
  throw new Error(`MEDIA_DRIVER "${config.media.driver}" is not implemented. Only "cloudinary" is available.`);
}

const c = config.media.cloudinary;
cloudinary.config({ cloud_name: c.cloudName, api_key: c.apiKey, api_secret: c.apiSecret, secure: true });

const FOLDERS = { image: 'karayanama/properties/images', video: 'karayanama/properties/videos' };

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Math.max(config.media.maxImageBytes, config.media.maxVideoBytes), files: 21 },
  fileFilter(_req, file, cb) {
    if (/^(image|video)\//.test(file.mimetype)) return cb(null, true);
    cb(Object.assign(new Error('Only image and video files are allowed'), { status: 422 }));
  },
}).any();

function uploadBuffer(buffer, resourceType = 'image') {
  return new Promise((resolve, reject) => {
    const options = { folder: FOLDERS[resourceType] || FOLDERS.image, resource_type: resourceType };
    if (resourceType === 'image') options.transformation = [{ quality: 'auto', fetch_format: 'auto' }];
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => (err ? reject(err) : resolve(result.secure_url)));
    stream.end(buffer);
  });
}

function createUploadSignature(resourceType = 'image') {
  const type = resourceType === 'video' ? 'video' : 'image';
  if (!c.cloudName || !c.apiKey || !c.apiSecret) throw new Error('Cloudinary is not configured');
  const timestamp = Math.round(Date.now() / 1000);
  const params = { folder: FOLDERS[type], timestamp };
  return {
    cloud_name: c.cloudName,
    api_key: c.apiKey,
    timestamp,
    folder: params.folder,
    signature: cloudinary.utils.api_sign_request(params, c.apiSecret),
    resource_type: type,
    upload_url: `https://api.cloudinary.com/v1_1/${c.cloudName}/${type}/upload`,
  };
}

/** Only accept media hosted in OUR account. */
const isTrustedUrl = (url) => Boolean(c.cloudName) && typeof url === 'string' && url.startsWith(`https://res.cloudinary.com/${c.cloudName}/`);

module.exports = { uploadMiddleware, uploadBuffer, createUploadSignature, isTrustedUrl };
