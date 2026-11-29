const path = require('path');
const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const { cloudinary } = require('./cloudinary');
const { ErrorResponse } = require('../middleware/errorHandler');

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * Validate uploaded image MIME type and file extension before streaming to Cloudinary.
 */
function imageFileFilter(req, file, cb) {
  const mimeType = (file?.mimetype || '').toLowerCase();
  const ext = path.extname(file?.originalname || '').toLowerCase();

  const isValidMime = ALLOWED_IMAGE_MIME_TYPES.has(mimeType);
  const isValidExtension = ext === '' || ALLOWED_IMAGE_EXTENSIONS.has(ext);

  if (isValidMime && isValidExtension) {
    return cb(null, true);
  }

  return cb(
    new ErrorResponse(
      'Invalid file type. Only JPG, JPEG, PNG, and WEBP images are allowed.',
      400
    ),
    false
  );
}

const fs = require('fs');

const isCloudinaryConfigured =
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_CLOUD_NAME !== 'your_cloud_name' &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_KEY !== 'your_api_key' &&
  process.env.CLOUDINARY_API_SECRET &&
  process.env.CLOUDINARY_API_SECRET !== 'your_api_secret';

let storage;
if (isCloudinaryConfigured) {
  storage = new CloudinaryStorage({
    cloudinary,
    params: {
      folder: 'mediqueue/uploads',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      transformation: [{ width: 1200, height: 1200, crop: 'limit', quality: 'auto' }],
    },
  });
} else {
  const uploadDir = path.join(__dirname, '..', 'uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      const cleanName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
      cb(null, `doc_${Date.now()}_${cleanName}${ext}`);
    },
  });
}

const upload = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
});

/**
 * Single-file Multer upload middleware expecting form field 'image'.
 */
const uploadSingle = upload.single('image');

// Expose Multer instance and helpers on the exported middleware for flexible imports
uploadSingle.upload = upload;
uploadSingle.uploadSingle = uploadSingle;
uploadSingle.single = upload.single.bind(upload);
uploadSingle.imageFileFilter = imageFileFilter;
uploadSingle.MAX_FILE_SIZE = MAX_FILE_SIZE;

module.exports = uploadSingle;
