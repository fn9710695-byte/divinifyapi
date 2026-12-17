import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { BookingsModule } from './bookings/bookings.module';
import { validateEnv } from './common/env';
import { DbModule } from './db/db.module';
import { GivingModule } from './giving/giving.module';
import { HealthModule } from './health/health.module';
import { LedgerModule } from './ledger/ledger.module';
import { ListingsModule } from './listings/listings.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';
import { RazorpayModule } from './payments/razorpay.client';
import { PrayerModule } from './prayer/prayer.module';
import { ScholarsModule } from './scholars/scholars.module';
import { StorefrontsModule } from './storefronts/storefronts.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DbModule,
    LedgerModule,
    RazorpayModule,
    AuthModule,
    UsersModule,
    ScholarsModule,
    StorefrontsModule,
    ListingsModule,
    BookingsModule,
    OrdersModule,
    GivingModule,
    PaymentsModule,
    PrayerModule,
    AdminModule,
    HealthModule,
  ],
})
export class AppModule {}
