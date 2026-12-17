import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FAITHS, Faith, SCHOLAR_ROLES, SCHOOLS, School, ScholarRole } from '@divinifyy/shared';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { ScholarsService } from './scholars.service';

class ApplyDto {
  @IsString() @Length(2, 120) displayName: string;
  @IsIn(FAITHS) faith: Faith;
  @IsOptional() @IsIn(SCHOOLS) school?: School;
  @IsArray() @ArrayNotEmpty() @IsIn(SCHOLAR_ROLES, { each: true }) roles: ScholarRole[];
  @IsIn(['FEMALE', 'MALE']) gender: 'FEMALE' | 'MALE';
  @IsArray() @ArrayNotEmpty() @IsString({ each: true }) languages: string[];
  @IsString() @Length(2, 80) city: string;
  @IsOptional() @IsLatitude() latitude?: number;
  @IsOptional() @IsLongitude() longitude?: number;
  @IsOptional() @IsBoolean() homeVisitsAllowed?: boolean;
  @IsOptional() @IsString() @Length(0, 2000) bio?: string;
}

class SearchDto {
  @IsOptional() @IsIn(FAITHS) faith?: Faith;
  @IsOptional() @IsIn(SCHOOLS) school?: School;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() language?: string;
  @IsOptional() @IsIn(['FEMALE', 'MALE']) gender?: 'FEMALE' | 'MALE';
  @IsOptional() @IsIn(SCHOLAR_ROLES) role?: ScholarRole;
}

@ApiTags('scholars')
@Controller('scholars')
export class ScholarsController {
  constructor(private readonly scholars: ScholarsService) {}

  @ApiBearerAuth()
  @Post('apply')
  apply(@CurrentUser() user: AuthUser, @Body() dto: ApplyDto) {
    return this.scholars.apply(user.id, dto);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.scholars.byUser(user.id);
  }

  @Public()
  @Get()
  search(@Query() q: SearchDto) {
    return this.scholars.search(q);
  }

  @Public()
  @Get(':id')
  profile(@Param('id', ParseUUIDPipe) id: string) {
    return this.scholars.publicProfile(id);
  }
}

@Module({
  controllers: [ScholarsController],
  providers: [ScholarsService],
  exports: [ScholarsService],
})
export class ScholarsModule {}
