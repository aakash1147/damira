import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  InfluencerCategory,
  InfluencerContactMethod,
  InfluencerPaymentPurpose,
  InfluencerStatus,
  PaymentMethod,
} from '@prisma/client';
import { PartialType } from '@nestjs/swagger';
import { PaginationDto } from '../../common/pagination/pagination.dto';

const trimOptional = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

export class CreateInfluencerDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  instagramUsername?: string | null;

  @Transform(trimOptional)
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  instagramProfileUrl?: string | null;

  @Transform(trimOptional)
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  otherSocialProfileUrl?: string | null;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(150)
  contactPerson?: string | null;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(30)
  mobileNumber?: string | null;

  @Transform(trimOptional)
  @IsOptional()
  @IsEmail()
  @MaxLength(191)
  email?: string | null;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string | null;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string | null;

  @IsEnum(InfluencerCategory)
  category!: InfluencerCategory;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  followerCount!: number;

  @IsOptional()
  @IsEnum(InfluencerContactMethod)
  preferredContactMethod?: InfluencerContactMethod;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  notes?: string | null;
}

export class UpdateInfluencerDto extends PartialType(CreateInfluencerDto) {}

export class UpdateInfluencerStatusDto {
  @IsEnum(InfluencerStatus)
  status!: InfluencerStatus;
}

export class QueryInfluencersDto extends PaginationDto {
  @IsOptional()
  @IsEnum(InfluencerCategory)
  category?: InfluencerCategory;

  @IsOptional()
  @IsEnum(InfluencerStatus)
  status?: InfluencerStatus;

  @IsOptional()
  @IsIn(['name', 'instagramUsername', 'city', 'category', 'followerCount', 'status', 'createdAt'])
  sortBy?: string = 'createdAt';
}

export class QueryInfluencerPaymentOptionsDto extends PaginationDto {}

export class QueryInfluencerPaymentsDto extends PaginationDto {
  @IsOptional()
  @IsUUID()
  influencerId?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsEnum(InfluencerPaymentPurpose)
  purpose?: InfluencerPaymentPurpose;
}

export class CreateInfluencerPaymentDto {
  @IsUUID()
  influencerId!: string;

  @IsDateString()
  paymentDate!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1000000000000)
  amount!: number;

  @IsIn(['UPI', 'BANK_TRANSFER', 'CASH', 'OTHER'])
  paymentMethod!: PaymentMethod;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(191)
  referenceNumber?: string | null;

  @IsEnum(InfluencerPaymentPurpose)
  purpose!: InfluencerPaymentPurpose;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(191)
  campaignName?: string | null;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  notes?: string | null;

  @IsUUID()
  idempotencyKey!: string;
}

export class UpdateInfluencerPaymentDto {
  @IsUUID()
  influencerId!: string;

  @IsDateString()
  paymentDate!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1000000000000)
  amount!: number;

  @IsIn(['UPI', 'BANK_TRANSFER', 'CASH', 'OTHER'])
  paymentMethod!: PaymentMethod;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(191)
  referenceNumber?: string | null;

  @IsEnum(InfluencerPaymentPurpose)
  purpose!: InfluencerPaymentPurpose;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(191)
  campaignName?: string | null;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  notes?: string | null;
}
