import { SetMetadata } from '@nestjs/common';
import { METADATA_KEY } from '#common/constants/index.js';

export const ThrottlePerEmail = () =>
  SetMetadata(METADATA_KEY.THROTTLE_PER_EMAIL, true);
