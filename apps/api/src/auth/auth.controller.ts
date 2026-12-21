import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';
import { Public } from '../common/auth';
import { AuthService } from './auth.service';

class RequestOtpDto {
  @Matches(/^\+[1-9]\d{7,14}$/)
  phone: string;
}

class VerifyOtpDto extends RequestOtpDto {
  @IsString()
  @Length(6, 6)
  code: string;
}

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class RequestEmailOtpDto {
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email: string;
}

class VerifyEmailOtpDto extends RequestEmailOtpDto {
  @IsString()
  @Length(6, 6)
  code: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('otp/request')
  @HttpCode(200)
  request(@Body() dto: RequestOtpDto) {
    return this.auth.requestOtp(dto.phone);
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(200)
  verify(@Body() dto: VerifyOtpDto) {
    return this.auth.verifyOtp(dto.phone, dto.code);
  }

  /** Sends a 6-digit sign-in code to an email address. */
  @Public()
  @Post('email/request')
  @HttpCode(200)
  requestEmail(@Body() dto: RequestEmailOtpDto) {
    return this.auth.requestEmailOtp(dto.email);
  }

  @Public()
  @Post('email/verify')
  @HttpCode(200)
  verifyEmail(@Body() dto: VerifyEmailOtpDto) {
    return this.auth.verifyEmailOtp(dto.email, dto.code);
  }
}
