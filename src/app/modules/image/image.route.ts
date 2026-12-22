import { Router } from 'express';
import auth from '../../middleware/auth';
import { imageFile } from '../../middleware/fileUpload';
import catchAsync from '../../utils/catchAsync';
import { uploadImage } from '../../utils/image';
import sendResponse from '../../utils/sendResponse';

const router = Router();

// For images inside other content, such as a skill icon. The returned address
// is then saved with that content.
router.post(
  '/',
  auth,
  imageFile,
  catchAsync(async (req, res) => {
    const image = await uploadImage(req.file!.buffer);
    sendResponse(res, 'Image is uploaded successfully', image);
  }),
);

export const ImageRoutes = router;
