import { fileURLToPath } from 'node:url';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './env.schema.js';

const ROOT_ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ROOT_ENV_FILE,
      validate: validateEnv,
    }),
  ],
})
export class AppConfigModule {}
