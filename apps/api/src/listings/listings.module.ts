import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CLASS_LEVELS,
  CLASS_MODES,
  CLASS_SUBJECTS,
  ClassLevel,
  ClassMode,
  ClassSubject,
  LISTING_TYPES,
  ListingType,
  PRODUCT_CATEGORY_KEYS,
  ProductCategory,
} from '@divinifyy/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { StorefrontsModule } from '../storefronts/storefronts.module';
import { ListingsService } from './listings.service';

export class ClassScheduleDto {
  @IsIn(CLASS_SUBJECTS) subject: ClassSubject;
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(7) @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true }) days: number[];
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) startTime: string;
  @IsOptional() @IsString() timeZone: string = 'Asia/Kolkata';
  @IsIn(CLASS_LEVELS) level: ClassLevel;
  @IsIn(CLASS_MODES) mode: ClassMode;
  @IsIn(['FEMALE', 'MALE']) teacherGender: 'FEMALE' | 'MALE';
  @IsIn(['KIDS', 'SISTERS', 'BROTHERS', 'ALL']) audience: 'KIDS' | 'SISTERS' | 'BROTHERS' | 'ALL';
}

export class CreateListingDto {
  @IsIn(LISTING_TYPES) type: ListingType;
  @IsString() @Length(3, 140) title: string;
  @IsOptional() @IsString() @Length(0, 5000) description?: string;
  @IsInt() @IsPositive() pricePaise: number;
  @IsOptional() @IsInt() @Min(5) @Max(24 * 60) durationMinutes?: number;
  @IsOptional() @IsInt() @Min(0) stock?: number;
  @IsOptional() @IsIn(PRODUCT_CATEGORY_KEYS) category?: ProductCategory;
  @IsOptional() @ValidateNested() @Type(() => ClassScheduleDto) classSchedule?: ClassScheduleDto;
}

class CatalogueQuery {
  /** Comma-separated listing types; defaults to products. */
  @IsOptional() @IsString() types?: string;
  @IsOptional() @IsString() @Length(1, 80) q?: string;
  @IsOptional() @IsString() store?: string;
  @IsOptional() @IsIn(PRODUCT_CATEGORY_KEYS) category?: ProductCategory;
}

class UpdateListingDto {
  @IsOptional() @IsIn(PRODUCT_CATEGORY_KEYS) category?: ProductCategory;
  @IsOptional() @ValidateNested() @Type(() => ClassScheduleDto) classSchedule?: ClassScheduleDto;
  @IsOptional() @IsString() @Length(3, 140) title?: string;
  @IsOptional() @IsString() @Length(0, 5000) description?: string;
  @IsOptional() @IsInt() @IsPositive() pricePaise?: number;
  @IsOptional() @IsInt() @Min(5) @Max(24 * 60) durationMinutes?: number;
  @IsOptional() @IsInt() @Min(0) stock?: number;
}

@ApiTags('listings')
@Controller('listings')
export class ListingsController {
  constructor(private readonly listings: ListingsService) {}

  @ApiBearerAuth()
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateListingDto) {
    return this.listings.create(user.id, dto);
  }

  @Public()
  @Get()
  catalogue(@Query() q: CatalogueQuery) {
    const types = q.types
      ?.split(',')
      .map((t) => t.trim().toUpperCase())
      .filter((t): t is ListingType => (LISTING_TYPES as readonly string[]).includes(t));
    return this.listings.catalogue({ types, search: q.q, store: q.store, category: q.category });
  }

  @ApiBearerAuth()
  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.listings.mine(user.id);
  }

  @ApiBearerAuth()
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateListingDto,
  ) {
    return this.listings.update(user.id, id, dto);
  }

  @Public()
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.listings.publicGet(id);
  }
}

@Module({
  imports: [StorefrontsModule],
  controllers: [ListingsController],
  providers: [ListingsService],
  exports: [ListingsService],
})
export class ListingsModule {}
