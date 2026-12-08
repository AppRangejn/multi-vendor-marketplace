import { Global, Module } from '@nestjs/common';
import { InboxService } from './inbox.service.js';
import { OutboxWriter } from './outbox.writer.js';

@Global()
@Module({
  providers: [OutboxWriter, InboxService],
  exports: [OutboxWriter, InboxService],
})
export class OutboxModule {}
