const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');

// Configure Cloudinary SDK from environment variables
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

/*
 * Helper to build a Multer uploader targeting a specific Cloudinary folder.
 * Useful later if we split doctor avatars, patient profiles, and clinic docs.
 */
function createUploader(folder = 'mediqueue/profiles') {
  const storage = new CloudinaryStorage({
    cloudinary,
    params: {
      folder,
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      transformation: [{ width: 500, height: 500, crop: 'limit' }],
    },
  });

  return multer({
    storage,
    limits: {
      fileSize: 5 * 1024 * 1024, // 5 MB max upload size
    },
  });
}

const defaultStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'mediqueue/uploads',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  },
});

const upload = multer({
  storage: defaultStorage,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

module.exports = {
  cloudinary,
  upload,
  createUploader,
};
