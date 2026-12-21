import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Router } from 'express';
import { z } from 'zod';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '../../uploads/listings');

fs.mkdirSync(uploadsDir, { recursive: true });

export const uploadsRouter = Router();

const MAX_BYTES_PER_IMAGE = 5 * 1024 * 1024; // 5 MB

const uploadImagesSchema = z.object({
  files: z
    .array(
      z.object({
        filename: z.string().trim().min(1).max(200),
        mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
        dataBase64: z.string().min(16),
      })
    )
    .min(1, 'Select at least one image.')
    .max(6, 'You can upload up to 6 images at a time.'),
});

function detectVerifiedImageExt(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

uploadsRouter.post(
  '/listing-images',
  express.json({ limit: '25mb' }),
  authenticateRequired,
  async (req, res, next) => {
    try {
      const parsed = uploadImagesSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'INVALID_UPLOAD', 'Invalid image upload request.', {
          issues: parsed.error.flatten(),
        });
      }

      const uploaded: Array<{ url: string; filename: string; mimeType: string; sizeBytes: number }> = [];
      const baseUrl = '/api/v1/uploads/listings';

      for (const file of parsed.data.files) {
        const cleanedB64 = file.dataBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
        const buffer = Buffer.from(cleanedB64, 'base64');

        if (buffer.byteLength === 0 || buffer.byteLength > MAX_BYTES_PER_IMAGE) {
          throw new AppError(400, 'FILE_TOO_LARGE', `${file.filename} exceeds the 5 MB per-image limit.`);
        }

        const verifiedExt = detectVerifiedImageExt(buffer);
        if (!verifiedExt) {
          throw new AppError(
            400,
            'UNSUPPORTED_IMAGE_FORMAT',
            `${file.filename} is not a valid JPEG, PNG, or WebP image.`
          );
        }

        const uniqueName = `${crypto.randomUUID()}.${verifiedExt}`;
        const destPath = path.join(uploadsDir, uniqueName);
        fs.writeFileSync(destPath, buffer, { flag: 'wx' });

        uploaded.push({
          url: `${baseUrl}/${uniqueName}`,
          filename: uniqueName,
          mimeType: verifiedExt === 'jpg' ? 'image/jpeg' : `image/${verifiedExt}`,
          sizeBytes: buffer.byteLength,
        });
      }

      res.status(201).json({
        success: true,
        message: `${uploaded.length} image(s) uploaded successfully.`,
        correlationId: req.correlationId,
        data: { files: uploaded },
      });
    } catch (err) {
      next(err);
    }
  }
);

uploadsRouter.get('/listings/:filename', (req, res, next) => {
  try {
    const filename = String(req.params.filename ?? '');
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(filename)) {
      throw new AppError(400, 'INVALID_FILENAME', 'Invalid media filename.');
    }

    const filePath = path.join(uploadsDir, filename);
    if (!fs.existsSync(filePath)) {
      throw new AppError(404, 'MEDIA_NOT_FOUND', 'Image not found.');
    }

    const ext = filename.split('.').pop()?.toLowerCase();
    const contentType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    next(err);
  }
});
