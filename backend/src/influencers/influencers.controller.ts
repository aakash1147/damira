import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequireAnyPermissions, RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { InfluencerStatus } from '@prisma/client';
import {
  CreateInfluencerDto,
  CreateInfluencerPaymentDto,
  QueryInfluencerPaymentOptionsDto,
  QueryInfluencerPaymentsDto,
  QueryInfluencersDto,
  UpdateInfluencerDto,
  UpdateInfluencerPaymentDto,
  UpdateInfluencerStatusDto,
} from './dto/influencer.dto';
import { InfluencersService } from './influencers.service';

const paymentReceiptInterceptor = FileInterceptor('file', {
  storage: diskStorage({
    destination: (_request, _file, callback) => {
      const directory = path.join(process.cwd(), 'uploads', 'expenses');
      fs.mkdirSync(directory, { recursive: true });
      callback(null, directory);
    },
    filename: (_request, file, callback) => {
      callback(null, `${Date.now()}-${randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_request, file, callback) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    callback(
      allowed.includes(file.mimetype)
        ? null
        : new BadRequestException('Only JPG, PNG, WebP, or PDF payment receipts are allowed.'),
      allowed.includes(file.mimetype),
    );
  },
});

@ApiTags('Influencer Management')
@ApiBearerAuth('bearer-jwt')
@Controller('influencers')
export class InfluencersController {
  constructor(private readonly influencers: InfluencersService) {}

  @Get('overview')
  @RequirePermissions('INFLUENCERS:VIEW_REPORTS')
  @ApiOperation({ summary: 'View influencer payment overview and monthly totals' })
  overview() {
    return this.influencers.overview();
  }

  @Get('payments')
  @RequirePermissions('INFLUENCERS:MANAGE_PAYMENTS')
  @ApiOperation({ summary: 'List influencer payments with pagination and filters' })
  findPayments(@Query() query: QueryInfluencerPaymentsDto) {
    return this.influencers.findPayments(query);
  }

  @Get('payment-options')
  @RequirePermissions('INFLUENCERS:MANAGE_PAYMENTS')
  @ApiOperation({ summary: 'List active influencers available for payment entry' })
  paymentOptions(@Query() query: QueryInfluencerPaymentOptionsDto) {
    return this.influencers.findPaymentOptions(query);
  }

  @Get('payment-options/:id')
  @RequirePermissions('INFLUENCERS:MANAGE_PAYMENTS')
  @ApiOperation({ summary: 'Get an active influencer for payment entry' })
  paymentOption(@Param('id') id: string) {
    return this.influencers.findPaymentOption(id);
  }

  @Get('payments/:id')
  @RequireAnyPermissions('INFLUENCERS:VIEW', 'INFLUENCERS:MANAGE_PAYMENTS')
  findPaymentById(@Param('id') id: string) {
    return this.influencers.findPaymentById(id);
  }

  @Post('payments')
  @RequirePermissions('INFLUENCERS:MANAGE_PAYMENTS')
  @UseInterceptors(paymentReceiptInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Record a payment and create its confirmed expense atomically' })
  createPayment(
    @Body() dto: CreateInfluencerPaymentDto,
    @CurrentUser('id') userId: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.influencers.createPayment(dto, userId, file);
  }

  @Put('payments/:id')
  @RequirePermissions('INFLUENCERS:MANAGE_PAYMENTS')
  @UseInterceptors(paymentReceiptInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Update a payment and its linked expense atomically' })
  updatePayment(
    @Param('id') id: string,
    @Body() dto: UpdateInfluencerPaymentDto,
    @CurrentUser('id') userId: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.influencers.updatePayment(id, dto, userId, file);
  }

  @Get()
  @RequirePermissions('INFLUENCERS:VIEW')
  @ApiOperation({ summary: 'Search, filter, sort, and paginate influencers' })
  findAll(@Query() query: QueryInfluencersDto) {
    return this.influencers.findAll(query);
  }

  @Post()
  @RequirePermissions('INFLUENCERS:CREATE')
  create(@Body() dto: CreateInfluencerDto, @CurrentUser('id') userId: string) {
    return this.influencers.create(dto, userId);
  }

  @Get(':id/payments')
  @RequirePermissions('INFLUENCERS:VIEW')
  getInfluencerPayments(
    @Param('id') id: string,
    @Query() query: QueryInfluencerPaymentsDto,
  ) {
    return this.influencers.getInfluencerPayments(id, query);
  }

  @Get(':id')
  @RequirePermissions('INFLUENCERS:VIEW')
  findById(@Param('id') id: string) {
    return this.influencers.findById(id);
  }

  @Put(':id')
  @RequirePermissions('INFLUENCERS:EDIT')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateInfluencerDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.influencers.update(id, dto, userId);
  }

  @Patch(':id/status')
  @RequirePermissions('INFLUENCERS:EDIT')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateInfluencerStatusDto,
    @CurrentUser('id') userId: string,
  ) {
    if (dto.status !== InfluencerStatus.ACTIVE && dto.status !== InfluencerStatus.INACTIVE) {
      throw new BadRequestException('Invalid influencer status.');
    }
    return this.influencers.setStatus(id, dto.status, userId);
  }
}
