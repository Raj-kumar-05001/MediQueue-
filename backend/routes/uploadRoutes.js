const express = require('express');
const { protect } = require('../middleware/auth');
const uploadSingle = require('../config/upload');
const { ErrorResponse } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * @route   POST /api/upload/image
 * @desc    Upload a single image to Cloudinary and return its URL
 * @access  Private
 */
router.post('/image', protect, uploadSingle, (req, res, next) => {
  if (!req.file) {
    return next(
      new ErrorResponse('Please attach an image file under the "image" field.', 400)
    );
  }

  let imageUrl = req.file.path || req.file.secure_url || req.file.url;

  if (req.file.filename && (!imageUrl || !imageUrl.startsWith('http'))) {
    imageUrl = `/uploads/${req.file.filename}`;
  }

  if (!imageUrl) {
    return next(
      new ErrorResponse('Image upload completed without a valid URL.', 500)
    );
  }

  console.log(`[Upload] Image uploaded by user=${req.user?._id}: ${imageUrl}`);

  return res.status(200).json({
    success: true,
    message: 'Image uploaded successfully',
    data: {
      url: imageUrl,
      publicId: req.file.filename || null,
      originalName: req.file.originalname || null,
      mimeType: req.file.mimetype || null,
      size: req.file.size || null,
    },
  });
});

module.exports = router;
