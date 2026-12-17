import { Body, Controller, Get, HttpCode, Module, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BOOKING_ACTIONS, BookingAction } from '@divinifyy/shared';
import { Type } from 'class-transformer';
import { IsDate, IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/auth';
import { ListingsModule } from '../listings/listings.module';
import { BookingsService } from './bookings.service';

class CreateBookingDto {
  @IsUUID() listingId: string;
  @Type(() => Date) @IsDate() startsAt: Date;
  /** Set for home or venue visits; leave out for online sessions. */
  @IsOptional() @IsString() @Length(5, 500) address?: string;
}

/** Actions a user can take directly. Payment, settlement and refunds happen elsewhere. */
const USER_ACTIONS = BOOKING_ACTIONS.filter(
  (a) => !['PAYMENT_CAPTURED', 'SETTLE', 'REFUND'].includes(a),
);

class BookingActionDto {
  @IsIn(USER_ACTIONS) action: BookingAction;
  /** Start or end code read out by the customer. */
  @IsOptional() @IsString() @Length(4, 4) code?: string;
  @IsOptional() @IsString() @Length(0, 500) note?: string;
}

@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBookingDto) {
    return this.bookings.create(user.id, dto);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.bookings.forCustomer(user.id);
  }

  @Get('scholar')
  asScholar(@CurrentUser() user: AuthUser) {
    return this.bookings.forScholarUser(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.getForUser(id, user);
  }

  @Post(':id/actions')
  @HttpCode(200)
  act(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BookingActionDto,
  ) {
    return this.bookings.act(id, user, dto.action, dto.code, dto.note);
  }
}

@Module({
  imports: [ListingsModule],
  controllers: [BookingsController],
  providers: [BookingsService],
  exports: [BookingsService],
})
export class BookingsModule {}
