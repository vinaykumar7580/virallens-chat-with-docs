import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { dismissReplacement, list, remove, replace, show, upload } from "../controllers/document.controller.js";
import { checkAuth } from "../middleware/requireAuth.js";
import { uploadPdf } from "../middleware/uploadPdf.js";

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => req.userId!,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many uploads, try again in a few minutes." },
});

export const documentRouter = Router();

documentRouter.use(checkAuth);

documentRouter.get("/", list);
documentRouter.post("/", uploadLimiter, uploadPdf, upload);
documentRouter.get("/:id", show);
documentRouter.delete("/:id", remove);
documentRouter.post("/:id/versions", uploadLimiter, uploadPdf, replace);
documentRouter.delete("/:id/replacement", dismissReplacement);
