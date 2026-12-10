import { Injectable, Logger } from '@nestjs/common';
import type { MailMessage, Mailer } from './mailer.port.js';

@Injectable()
export class LogMailer implements Mailer {
  private readonly logger = new Logger(LogMailer.name);

  send(message: MailMessage): Promise<void> {
    this.logger.log(message, 'Mock email sent');
    return Promise.resolve();
  }
}
