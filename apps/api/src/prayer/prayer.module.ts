import { Controller, Get, Header, Module, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PRAYER_METHODS, PrayerMethod, SCHOOLS, School } from '@divinifyy/shared';
import { Type } from 'class-transformer';
import { IsIn, IsLatitude, IsLongitude, IsOptional, IsString, Matches } from 'class-validator';
import { Public } from '../common/auth';
import { PrayerService } from './prayer.service';

class TimesQuery {
  @Type(() => Number) @IsLatitude() lat: number;
  @Type(() => Number) @IsLongitude() lng: number;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) date?: string;
  @IsOptional() @IsString() tz: string = 'Asia/Kolkata';
  /** Karachi (University of Islamic Sciences) is the usual default in India. */
  @IsOptional() @IsIn(PRAYER_METHODS) method: PrayerMethod = 'KARACHI';
  @IsOptional() @IsIn(SCHOOLS) school?: School;
}

class MonthQuery {
  @Type(() => Number) @IsLatitude() lat: number;
  @Type(() => Number) @IsLongitude() lng: number;
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month: string;
  @IsOptional() @IsString() tz: string = 'Asia/Kolkata';
  @IsOptional() @IsIn(PRAYER_METHODS) method: PrayerMethod = 'KARACHI';
  @IsOptional() @IsIn(SCHOOLS) school?: School;
}

class QiblaQuery {
  @Type(() => Number) @IsLatitude() lat: number;
  @Type(() => Number) @IsLongitude() lng: number;
}

@ApiTags('prayer')
@Controller('prayer')
export class PrayerController {
  constructor(private readonly prayer: PrayerService) {}

  @Public()
  @Get('times')
  @Header('Cache-Control', 'public, max-age=3600, s-maxage=86400')
  times(@Query() q: TimesQuery) {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: q.tz }).format(new Date());
    return this.prayer.times({
      latitude: q.lat,
      longitude: q.lng,
      date: q.date ?? today,
      timeZone: q.tz,
      method: q.method,
      school: q.school,
    });
  }

  @Public()
  @Get('month')
  @Header('Cache-Control', 'public, max-age=86400, s-maxage=604800')
  month(@Query() q: MonthQuery) {
    return this.prayer.month({
      latitude: q.lat,
      longitude: q.lng,
      month: q.month,
      timeZone: q.tz,
      method: q.method,
      school: q.school,
    });
  }

  @Public()
  @Get('qibla')
  @Header('Cache-Control', 'public, max-age=86400')
  qibla(@Query() q: QiblaQuery) {
    return this.prayer.qibla(q.lat, q.lng);
  }
}

@Module({ controllers: [PrayerController], providers: [PrayerService], exports: [PrayerService] })
export class PrayerModule {}
