import { Body, Controller, Get, HttpCode, Module, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { AuthUser, CurrentUser } from '../common/auth';
import { OrdersService } from './orders.service';

class CartItemDto {
  @IsUUID() listingId: string;
  @IsInt() @Min(1) @Max(50) quantity: number;
}

class CreateOrderDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  items: CartItemDto[];

  @IsOptional() @IsString() @Length(5, 500) shippingAddress?: string;
}

class SubOrderStatusDto {
  @IsIn(['ACCEPTED', 'SHIPPED', 'DELIVERED']) status: 'ACCEPTED' | 'SHIPPED' | 'DELIVERED';
}

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.orders.create(user.id, dto.items, dto.shippingAddress);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.orders.forCustomer(user.id);
  }

  @Get('seller')
  seller(@CurrentUser() user: AuthUser) {
    return this.orders.forSeller(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.getForCustomer(id, user.id);
  }

  @Post('sub/:id/status')
  @HttpCode(200)
  status(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubOrderStatusDto,
  ) {
    return this.orders.updateSubOrderStatus(user.id, id, dto.status);
  }
}

@Module({ controllers: [OrdersController], providers: [OrdersService], exports: [OrdersService] })
export class OrdersModule {}
