import type { Request, Response } from 'express';
import { cloudinary } from '../config/cloudinary';
import type { AuthedRequest } from '../types/auth';

// ---------- POST /api/upload ----------

export const uploadImage = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ success: false, message: 'Aucun fichier fourni.' });
      return;
    }

    // Upload vers Cloudinary
    const result = await new Promise<{ secure_url: string }>(
      (resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: 'hawjeyek',
            resource_type: 'image',
            transformation: [
              { width: 800, height: 800, crop: 'limit' },
              { quality: 'auto:good' },
              { fetch_format: 'auto' },
            ],
          },
          (error, result) => {
            if (error) return reject(error);
            if (!result) {
              return reject(new Error('Cloudinary n’a pas retourné de résultat.'));
            }
            resolve({ secure_url: result.secure_url });
          },
        );

        uploadStream.end(file.buffer);
      },
    );

    res.status(200).json({ url: result.secure_url });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- DELETE /api/upload/:publicId ----------

export const deleteImage = async (
  req: Request<{ publicId: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const { publicId } = req.params;
    if (!publicId) {
      res.status(400).json({ success: false, message: 'publicId requis.' });
      return;
    }

    await cloudinary.uploader.destroy(publicId);

    res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};