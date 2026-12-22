import { Router } from 'express';
import { AuthRoutes } from '../modules/auth/auth.route';
import { BackupRoutes } from '../modules/backup/backup.route';
import { ContactRoutes } from '../modules/contact/contact.route';
import { ContentRoutes } from '../modules/content/content.route';
import { ImageRoutes } from '../modules/image/image.route';
import { ProfileRoutes } from '../modules/profile/profile.route';
import { SectionRoutes } from '../modules/section/section.route';

const router = Router();

router.use('/auth', AuthRoutes);
router.use('/backup', BackupRoutes);
router.use('/contact', ContactRoutes);
router.use('/profile', ProfileRoutes);
router.use('/section', SectionRoutes);
router.use('/image', ImageRoutes);

router.use(ContentRoutes);

export const AllRoutes = router;
