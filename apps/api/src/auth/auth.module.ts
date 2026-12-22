import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthGuard } from '../common/auth';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { DevEmailSender, DisabledEmailSender, EMAIL_SENDER, SmtpEmailSender, gmailSettings } from './email';
import { DevSmsSender, DisabledSmsSender, Msg91SmsSender, SMS_SENDER } from './sms';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: config.get<string>('JWT_EXPIRES_IN', '15m') as never },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    { provide: APP_GUARD, useClass: AuthGuard },
    {
      provide: SMS_SENDER,
      inject: [ConfigService],
      // Real SMS once MSG91 keys are set; logged codes in test mode; else off.
      useFactory: (config: ConfigService) => {
        const key = config.get<string>('MSG91_AUTH_KEY');
        const template = config.get<string>('MSG91_OTP_TEMPLATE_ID');
        if (key && template) return new Msg91SmsSender(key, template);
        return config.get('OTP_DEV_MODE') === 'true' ? new DevSmsSender() : new DisabledSmsSender();
      },
    },
    {
      provide: EMAIL_SENDER,
      inject: [ConfigService],
      // An email service (SMTP_*) comes first, then Gmail; test mode logs
      // codes; with neither, email sign-in is off.
      useFactory: (config: ConfigService) => {
        const fromName = config.get<string>('EMAIL_FROM_NAME') || 'Divinifyy';
        const host = config.get<string>('SMTP_HOST');
        const smtpUser = config.get<string>('SMTP_USER');
        const smtpPass = config.get<string>('SMTP_PASS');
        const from = config.get<string>('EMAIL_FROM');
        if (host && smtpUser && smtpPass && from) {
          return new SmtpEmailSender({
            label: 'the email service',
            host,
            port: Number(config.get('SMTP_PORT') || 587),
            user: smtpUser,
            pass: smtpPass,
            from,
            fromName,
          });
        }
        const user = config.get<string>('GMAIL_USER');
        const pass = config.get<string>('GMAIL_APP_PASSWORD');
        if (user && pass) return new SmtpEmailSender(gmailSettings(user, pass, fromName));
        return config.get('OTP_DEV_MODE') === 'true' ? new DevEmailSender() : new DisabledEmailSender();
      },
    },
  ],
  exports: [AuthService],
})
export class AuthModule {}
