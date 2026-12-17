import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Response } from 'express';
import { InvalidBookingTransition } from '@divinifyy/shared';
import { DomainError } from './errors';

@Catch()
export class DomainErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof DomainError) {
      return res.status(exception.status).json({ code: exception.code, message: exception.message });
    }
    if (exception instanceof InvalidBookingTransition) {
      return res.status(409).json({ code: 'INVALID_TRANSITION', message: exception.message });
    }
    if (exception instanceof HttpException) {
      return res.status(exception.getStatus()).json(exception.getResponse());
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    return res.status(500).json({ code: 'INTERNAL', message: 'Something went wrong' });
  }
}
