import { Body, Controller, Get, HttpCode, Module, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DONATION_FUNDS, Fund } from '@divinifyy/shared';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsUUID, Min, ValidateNested } from 'class-validator';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { GivingService } from './giving.service';

class AssetsDto {
  @IsInt() @Min(0) cash = 0;
  @IsNumber() @Min(0) goldGrams = 0;
  @IsNumber() @Min(0) silverGrams = 0;
  @IsInt() @Min(0) investments = 0;
  @IsInt() @Min(0) businessInventory = 0;
  @IsInt() @Min(0) receivables = 0;
  @IsInt() @Min(0) otherAssets = 0;
}

class LiabilitiesDto {
  @IsInt() @Min(0) debtsDueNow = 0;
}

class CalculateDto {
  @ValidateNested() @Type(() => AssetsDto) assets: AssetsDto;
  @ValidateNested() @Type(() => LiabilitiesDto) liabilities: LiabilitiesDto;
  @IsOptional() @IsIn(['GOLD', 'SILVER']) nisabBasis: 'GOLD' | 'SILVER' = 'SILVER';
}

class DonateDto {
  @IsUUID() causeId: string;
  @IsIn(DONATION_FUNDS) fund: Fund;
  @IsInt() @Min(100) amountPaise: number;
}

class CausesQuery {
  @IsOptional() @IsIn(DONATION_FUNDS) fund?: Fund;
}

@ApiTags('giving')
@Controller('giving')
export class GivingController {
  constructor(private readonly giving: GivingService) {}

  @Public()
  @Post('zakat/calculate')
  @HttpCode(200)
  calculate(@Body() dto: CalculateDto) {
    return this.giving.calculate(dto.assets, dto.liabilities, dto.nisabBasis);
  }

  @Public()
  @Get('causes')
  causes(@Query() q: CausesQuery) {
    return this.giving.listCauses(q.fund);
  }

  @ApiBearerAuth()
  @Post('donations')
  donate(@CurrentUser() user: AuthUser, @Body() dto: DonateDto) {
    return this.giving.createDonation(user.id, dto);
  }

  @ApiBearerAuth()
  @Get('donations/mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.giving.forDonor(user.id);
  }
}

@Module({ controllers: [GivingController], providers: [GivingService], exports: [GivingService] })
export class GivingModule {}
