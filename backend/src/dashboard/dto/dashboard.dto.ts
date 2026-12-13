import { Transform, Type } from 'class-transformer';
import { IsArray, IsDateString, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class DashboardQueryDto {
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class UpsertBusinessTargetDto {
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  year!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @Type(() => Number)
  @Min(0)
  revenueTarget!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  ordersTarget!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  newCustomersTarget!: number;
}

export class DashboardPreferenceDto {
  @IsOptional()
  @IsString()
  datePreset?: string;

  @IsOptional()
  @IsArray()
  hiddenSections?: string[];

  @IsOptional()
  @IsArray()
  sectionOrder?: string[];
}
