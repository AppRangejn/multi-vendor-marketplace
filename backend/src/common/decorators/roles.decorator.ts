import { SetMetadata } from '@nestjs/common';
import { METADATA_KEY, type Role } from '#common/constants/index.js';

export const Roles = (...roles: Role[]) =>
  SetMetadata(METADATA_KEY.ROLES, roles);
