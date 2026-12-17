import { Body, Controller, Get, Inject, Injectable, Module, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FAITHS, Faith, SCHOOLS, School } from '@divinifyy/shared';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { eq } from 'drizzle-orm';
import { AuthUser, CurrentUser } from '../common/auth';
import { notFound } from '../common/errors';
import { DB, Database } from '../db/db.module';
import { users } from '../db/schema';

class UpdateMeDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @IsIn(FAITHS) faith?: Faith;
  @IsOptional() @IsIn(SCHOOLS) school?: School;
  @IsOptional() @IsString() @Length(2, 8) language?: string;
  @IsOptional() @IsIn(['FEMALE', 'MALE']) scholarGenderPref?: 'FEMALE' | 'MALE';
}

@Injectable()
export class UsersService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async get(id: string) {
    const [u] = await this.db.select().from(users).where(eq(users.id, id));
    if (!u) throw notFound('User');
    return u;
  }

  async update(id: string, dto: UpdateMeDto) {
    const [u] = await this.db.update(users).set(dto).where(eq(users.id, id)).returning();
    return u;
  }
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.users.get(user.id);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.users.update(user.id, dto);
  }
}

@Module({ controllers: [UsersController], providers: [UsersService], exports: [UsersService] })
export class UsersModule {}
