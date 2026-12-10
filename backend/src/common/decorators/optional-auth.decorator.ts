import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { METADATA_KEY } from '#common/constants/index.js';
import { Public } from './public.decorator.js';

export const OptionalAuth = () =>
  applyDecorators(
    Public(),
    SetMetadata(METADATA_KEY.OPTIONAL_AUTH, true),
    ApiBearerAuth(),
  );
