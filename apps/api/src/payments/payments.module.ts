import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Module,
  Post,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsString, IsUUID } from 'class-validator';
import { Request } from 'express';
import { BookingsModule } from '../bookings/bookings.module';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { GivingModule } from '../giving/giving.module';
import { OrdersModule } from '../orders/orders.module';
import { PaymentsService, Purpose } from './payments.service';
import { RazorpayModule } from './razorpay.client';

class CheckoutDto {
  @IsIn(['BOOKING', 'ORDER', 'DONATION']) purpose: Purpose;
  @IsUUID() referenceId: string;
}

class VerifyDto {
  @IsString() razorpay_order_id: string;
  @IsString() razorpay_payment_id: string;
  @IsString() razorpay_signature: string;
}

class DevCaptureDto {
  @IsString() providerOrderId: string;
}

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @ApiBearerAuth()
  @Post('checkout')
  checkout(@CurrentUser() user: AuthUser, @Body() dto: CheckoutDto) {
    return this.payments.createCheckout(dto.purpose, dto.referenceId, user);
  }

  @ApiBearerAuth()
  @Post('verify')
  @HttpCode(200)
  verify(@Body() dto: VerifyDto) {
    return this.payments.verifyCheckout(
      dto.razorpay_order_id,
      dto.razorpay_payment_id,
      dto.razorpay_signature,
    );
  }

  @Public()
  @Post('webhooks/razorpay')
  @HttpCode(200)
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature?: string,
    @Headers('x-razorpay-event-id') eventId?: string,
  ) {
    return this.payments.handleWebhook(req.rawBody, signature, eventId);
  }

  /** Local development without Razorpay keys: simulate a successful payment. */
  @ApiBearerAuth()
  @Post('dev/capture')
  @HttpCode(200)
  devCapture(@Body() dto: DevCaptureDto) {
    return this.payments.devCapture(dto.providerOrderId);
  }
}

@Module({
  imports: [RazorpayModule, BookingsModule, OrdersModule, GivingModule],
  controllers: [PaymentsController],
  providers: [PaymentsService],
})
export class PaymentsModule {}
