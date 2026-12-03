import { Router } from 'express';
import {
  ADMIN_WORKSPACE_ROLES,
  requireAuth,
  requireRoles,
} from '../lib/security.ts';
import adminMembersRoutes from './adminMembers.ts';
import adminOperationsRoutes from './adminOperations.ts';

const router = Router();

router.use('/api/admin', requireAuth, requireRoles(...ADMIN_WORKSPACE_ROLES));
router.use(adminMembersRoutes);
router.use(adminOperationsRoutes);

export default router;
