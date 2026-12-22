import { Body, Controller, Get, Headers, HttpCode, Injectable, Module, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DONATION_FUNDS, FAITHS, Faith, SCHOLAR_ROLES, SCHOOLS, School, ScholarRole, Fund } from '@divinifyy/shared';
import { Transform, Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, ValidateNested } from 'class-validator';
import { CreateListingDto } from '../listings/listings.module';
import { StorefrontsModule } from '../storefronts/storefronts.module';
import { StorefrontsService } from '../storefronts/storefronts.service';
import { BookingsModule } from '../bookings/bookings.module';
import { BookingsService, DISPUTE_WINDOW_HOURS } from '../bookings/bookings.service';
import { AuthUser, CurrentUser, Public, Roles } from '../common/auth';
import { unauthorized } from '../common/errors';
import { GivingModule } from '../giving/giving.module';
import { GivingService } from '../giving/giving.service';
import { ListingsModule } from '../listings/listings.module';
import { ListingsService } from '../listings/listings.service';
import { OrdersModule } from '../orders/orders.module';
import { OrdersService } from '../orders/orders.service';
import { ScholarsModule } from '../scholars/scholars.module';
import { ScholarsService } from '../scholars/scholars.service';
import { AdminAccessController, AdminOpsController, AdminOpsService } from './admin-ops';
import { AdminManageController, AdminManageService } from './admin-manage';

class ScholarDecisionDto {
  @IsIn(['APPROVE', 'REJECT', 'SUSPEND']) decision: 'APPROVE' | 'REJECT' | 'SUSPEND';
  @IsOptional() @IsBoolean() policeVerified?: boolean;
}

class NewStoreDto {
  @IsString() @Length(3, 60) slug: string;
  @IsString() @Length(2, 120) name: string;
  @IsOptional() @IsString() @Length(0, 160) tagline?: string;
}

/** Add a hafiz, imam or other scholar directly, already verified. */
class AdminCreateScholarDto {
  /** At least one of phone and email: the scholar signs in with it. */
  @IsOptional() @Matches(/^\+[1-9]\d{7,14}$/) phone?: string;
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsEmail() @MaxLength(254) email?: string;
  @IsString() @Length(2, 120) displayName: string;
  @IsIn(FAITHS) faith: Faith = 'ISLAM';
  @IsOptional() @IsIn(SCHOOLS) school?: School;
  @IsArray() @ArrayNotEmpty() @IsIn(SCHOLAR_ROLES, { each: true }) roles: ScholarRole[];
  @IsIn(['FEMALE', 'MALE']) gender: 'FEMALE' | 'MALE';
  @IsArray() @ArrayNotEmpty() @IsString({ each: true }) languages: string[];
  @IsString() @Length(2, 80) city: string;
  @IsOptional() @IsBoolean() homeVisitsAllowed?: boolean;
  @IsOptional() @IsBoolean() policeVerified?: boolean;
  @IsOptional() @IsString() @Length(0, 2000) bio?: string;
  @IsOptional() @ValidateNested() @Type(() => NewStoreDto) store?: NewStoreDto;
}

class ListingReviewDto {
  @IsBoolean() approve: boolean;
  @IsOptional() @IsString() @Length(0, 500) note?: string;
}

class CreateCauseDto {
  @IsString() @Length(2, 160) name: string;
  @IsOptional() @IsString() @Length(0, 2000) description?: string;
  @IsArray() @ArrayNotEmpty() @IsIn(DONATION_FUNDS, { each: true }) allowedFunds: Fund[];
  @IsOptional() @IsBoolean() has80G?: boolean;
  @IsOptional() @IsBoolean() hasFcra?: boolean;
}

class StatusQuery {
  @IsOptional()
  @IsIn(['PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED'])
  status: 'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' = 'PENDING';
}

/** The scheduled jobs. Safe to run repeatedly. */
@Injectable()
export class JobsService {
  constructor(
    private readonly bookings: BookingsService,
    private readonly orders: OrdersService,
  ) {}

  async run() {
    const expired = await this.bookings.expireStaleUnpaid();
    const settledBookings = await this.bookings.settleDue();
    const settledSubOrders = await this.orders.settleDelivered(
      new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7-day return window
    );
    return { expired, settledBookings, settledSubOrders, disputeWindowHours: DISPUTE_WINDOW_HOURS };
  }
}

/**
 * Endpoint for schedulers (Netlify Scheduled Functions, Vercel Cron, etc.).
 * Authenticated with a shared secret rather than a user login, because
 * login tokens expire after 15 minutes.
 */
@ApiTags('admin')
@Controller('jobs')
export class JobsController {
  constructor(
    private readonly jobs: JobsService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('run')
  @HttpCode(200)
  run(@Headers('authorization') authorization?: string) {
    const secret = this.config.get<string>('JOBS_SECRET') || this.config.get<string>('CRON_SECRET');
    const given = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const a = Buffer.from(given);
    const b = Buffer.from(secret ?? '');
    if (!secret || a.length !== b.length || !timingSafeEqual(a, b)) throw unauthorized('Invalid job secret');
    return this.jobs.run();
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(
    private readonly scholars: ScholarsService,
    private readonly listings: ListingsService,
    private readonly bookings: BookingsService,
    private readonly orders: OrdersService,
    private readonly giving: GivingService,
    private readonly jobs: JobsService,
    private readonly stores: StorefrontsService,
  ) {}

  @Roles('ADMIN')
  @Post('scholars')
  createScholar(@Body() dto: AdminCreateScholarDto) {
    return this.scholars.createByAdmin(dto);
  }

  @Roles('ADMIN')
  @Get('storefronts')
  storefronts() {
    return this.stores.listAll();
  }

  /** Add a product or service to any store; it goes live immediately. */
  @Roles('ADMIN')
  @Post('storefronts/:id/listings')
  addListing(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateListingDto) {
    return this.listings.createForStore(id, dto);
  }

  @Roles('ADMIN')
  @Get('scholars')
  scholarQueue(@Query() q: StatusQuery) {
    return this.scholars.listByStatus(q.status);
  }

  @Roles('ADMIN')
  @Post('scholars/:id/decision')
  @HttpCode(200)
  decideScholar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ScholarDecisionDto) {
    return this.scholars.decide(id, dto.decision, dto.policeVerified);
  }

  @Roles('ADMIN')
  @Get('listings/pending')
  pendingListings() {
    return this.listings.pendingReview();
  }

  @Roles('ADMIN')
  @Post('listings/:id/review')
  @HttpCode(200)
  reviewListing(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ListingReviewDto) {
    return this.listings.review(id, dto.approve, dto.note);
  }

  /** Causes that may receive Zakat and other funds are approved by the Shariah board. */
  @Roles('SHARIAH_BOARD')
  @Post('causes')
  createCause(@CurrentUser() user: AuthUser, @Body() dto: CreateCauseDto) {
    return this.giving.createCause({ ...dto, approvedBy: user.id });
  }

  @Roles('ADMIN')
  @Post('bookings/:id/refund')
  @HttpCode(200)
  refundBooking(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.refund(id, user.id, 'Refunded by admin');
  }

  /**
   * Scheduled jobs, exposed for now so a scheduler (e.g. EventBridge or a
   * Kubernetes CronJob) can call them. Safe to run repeatedly.
   */
  @Roles('ADMIN')
  @Post('jobs/run')
  @HttpCode(200)
  runJobs() {
    return this.jobs.run();
  }
}

@Module({
  imports: [ScholarsModule, StorefrontsModule, ListingsModule, BookingsModule, OrdersModule, GivingModule],
  controllers: [AdminController, AdminOpsController, AdminAccessController, AdminManageController, JobsController],
  providers: [JobsService, AdminOpsService, AdminManageService],
})
export class AdminModule {}
