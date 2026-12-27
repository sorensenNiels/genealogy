import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { MailProcessor } from "./mail.processor.js";
import { MAIL_QUEUE, MailService } from "./mail.service.js";

@Module({
  imports: [
    BullModule.registerQueue({
      name: MAIL_QUEUE,
      defaultJobOptions: {
        // Five tries over about a minute and a quarter, for a mail server
        // that's briefly away.
        attempts: 5,
        backoff: { type: "exponential", delay: 5000 },
        // Mails carry sign-in codes and invitation links, which mustn't stay
        // in Redis once the mail is sent or given up on. The processor logs
        // every failure.
        removeOnComplete: true,
        removeOnFail: true,
      },
    }),
  ],
  providers: [MailService, MailProcessor],
  exports: [MailService],
})
export class MailModule {}
