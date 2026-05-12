import express, {Request, Response} from 'express';
import {upload} from '../middlewares/upload.middleware';
import prisma from "../prisma";
import path from 'path';
import fs from 'fs';

const router = express.Router();

const uploadTempImages = async (req: Request, res: Response) => {
  try {
    if (!req.files || !Array.isArray(req.files)) {
      return res.status(400).json({error: 'No files uploaded'});
    }

    const tempUploadDir = path.join(__dirname, '../../uploads');
    if (!fs.existsSync(tempUploadDir)) {
      fs.mkdirSync(tempUploadDir, {recursive: true});
    }

    const files = (req.files as Express.Multer.File[]).map(file => ({
      url: `/uploads/${file.filename}`,
      filename: file.filename,
      size: file.size,
      mimetype: file.mimetype,
      createdAt: new Date().toISOString()
    }));

    res.status(200).json({
      success: true,
      message: 'Files uploaded temporarily',
      images: files.map((file) => file.url),
    });

  } catch (error) {
    console.error('Error uploading temporary images:', error);
    res.status(500).json({
      error: 'Failed to upload images',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

const uploadFlatImages = async (req: Request, res: Response) => {
  try {
    if (!req.files || !Array.isArray(req.files)) {
      return res.status(400).json({error: 'No files uploaded'});
    }

    const files = (req.files as Express.Multer.File[]).map(file => ({
      url: `/uploads/flats/${file.filename}`,
      filename: file.originalname,
      size: file.size,
      mimetype: file.mimetype,
      flatId: req.body.flatId ? parseInt(req.body.flatId) : null
    }));

    const createdImages = await prisma.image.createMany({
      data: files
    });

    res.status(201).json(createdImages);
  } catch (error) {
    console.error('Error uploading images:', error);
    res.status(500).json({error: 'Failed to upload images'});
  }
};

const getFlatImages = async (req: Request, res: Response) => {
  try {
    const flatId = parseInt(req.params.flatId);
    const images = await prisma.image.findMany({
      where: {flatId}
    });
    res.json(images);
  } catch (error) {
    res.status(500).json({error: 'Failed to fetch images'});
  }
};

// @ts-ignore
router.post('/temp-images', upload.array('images', 10), uploadTempImages);
// @ts-ignore
router.post('/:flatId/images', upload.array('flat_images', 10), uploadFlatImages);
router.get('/:flatId/images', getFlatImages);

export default router;
