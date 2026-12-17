import { Body, Controller, Get, HttpCode, Module, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { ScholarsModule } from '../scholars/scholars.module';
import { StorefrontsService } from './storefronts.service';

class CreateStorefrontDto {
  @IsString() @Length(3, 60) slug: string;
  @IsString() @Length(2, 120) name: string;
  @IsOptional() @IsString() @Length(0, 160) tagline?: string;
  @IsOptional() @IsString() @Length(0, 5000) about?: string;
}

class UpdateStorefrontDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @Length(0, 160) tagline?: string;
  @IsOptional() @IsString() @Length(0, 5000) about?: string;
}

@ApiTags('storefronts')
@Controller('storefronts')
export class StorefrontsController {
  constructor(private readonly stores: StorefrontsService) {}

  @ApiBearerAuth()
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateStorefrontDto) {
    return this.stores.create(user.id, dto);
  }

  @ApiBearerAuth()
  @Get('me')
  mine(@CurrentUser() user: AuthUser) {
    return this.stores.mine(user.id);
  }

  @ApiBearerAuth()
  @Patch('me')
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateStorefrontDto) {
    return this.stores.update(user.id, dto);
  }

  @Public()
  @Get(':slug')
  bySlug(@Param('slug') slug: string) {
    return this.stores.publicBySlug(slug);
  }

  @ApiBearerAuth()
  @Post(':slug/follow')
  @HttpCode(200)
  follow(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.stores.follow(user.id, slug);
  }
}

@Module({
  imports: [ScholarsModule],
  controllers: [StorefrontsController],
  providers: [StorefrontsService],
  exports: [StorefrontsService],
})
export class StorefrontsModule {}
