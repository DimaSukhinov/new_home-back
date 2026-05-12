import multer from 'multer';
import path from 'path';
import {Request} from 'express';

const storage = multer.diskStorage({
  destination: (req: Request, file, cb) => {
    let uploadPath = 'public/uploads/';
    if (file.fieldname === 'flat_images') {
      uploadPath += 'flats/';
    }
    cb(null, uploadPath);
  },
  filename: (req: Request, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, uniqueSuffix + ext);
  }
});

const fileFilter = (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPEG, PNG and WEBP are allowed!'));
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {fileSize: 10 * 1024 * 1024}
});
