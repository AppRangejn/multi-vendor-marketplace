import { SetMetadata } from '@nestjs/common';
import { METADATA_KEY } from '#common/constants/index.js';

export const Public = () => SetMetadata(METADATA_KEY.IS_PUBLIC, true);
