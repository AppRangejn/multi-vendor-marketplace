import { Global, Module } from '@nestjs/common';
import { DI_TOKEN } from '#common/constants/index.js';
import { LogMailer } from './log-mailer.js';

@Global()
@Module({
  providers: [{ provide: DI_TOKEN.MAILER, useClass: LogMailer }],
  exports: [DI_TOKEN.MAILER],
})
export class MailerModule {}
