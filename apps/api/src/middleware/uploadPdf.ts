import type { NextFunction, Request, Response } from "express";
import multer from "multer";

export const MAX_UPLOAD_MB = 10;

class NotPdfError extends Error {}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 0, parts: 2 },
  fileFilter(_req, file, accept) {
    const isPdf = file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf");
    if (isPdf) accept(null, true);
    else accept(new NotPdfError());
  },
}).single("file");

export function uploadPdf(req: Request, res: Response, next: NextFunction) {
  upload(req, res, (error: unknown) => {
    if (!error) return next();

    if (error instanceof NotPdfError) {
      res.status(415).json({ error: "Only PDF files can be uploaded." });
      return;
    }
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        res.status(413).json({ error: `PDFs must be ${MAX_UPLOAD_MB} MB or smaller.` });
        return;
      }
      res.status(400).json({ error: 'Upload one PDF at a time, in a form field named "file".' });
      return;
    }
    next(error);
  });
}
