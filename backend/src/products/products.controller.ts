import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProductPriceType } from '@prisma/client';
import { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import {
  CreateProductAttributeDto,
  CreateProductCategoryDto,
  CreateProductDto,
  CreateProductVariantDto,
  CreateProductVariantPriceDto,
  ProductQueryDto,
  UpdateActiveStatusDto,
  UpdateProductCategoryDto,
  UpdateProductDto,
  UpdateProductVariantDto,
} from './dto/product.dto';
import { ProductsService } from './products.service';

@ApiTags('Product Categories')
@ApiBearerAuth('bearer-jwt')
@Controller('product-categories')
export class ProductCategoriesController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @RequirePermissions('PRODUCTS:VIEW')
  @ApiOperation({ summary: 'List product categories with parent, child and product counts' })
  findAll(@Query('includeInactive') includeInactive = 'true') {
    return this.productsService.findCategories(includeInactive !== 'false');
  }

  @Post()
  @RequirePermissions('PRODUCTS:MANAGE_CATEGORIES')
  @ApiOperation({ summary: 'Create a product category or subcategory' })
  create(@Body() dto: CreateProductCategoryDto, @CurrentUser('id') userId: string) {
    return this.productsService.createCategory(dto, userId);
  }

  @Put(':id')
  @RequirePermissions('PRODUCTS:MANAGE_CATEGORIES')
  @ApiOperation({ summary: 'Update a category, parent, image or display order' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProductCategoryDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.productsService.updateCategory(id, dto, userId);
  }

  @Patch(':id/status')
  @RequirePermissions('PRODUCTS:MANAGE_CATEGORIES')
  @ApiOperation({ summary: 'Activate or deactivate a category' })
  setStatus(
    @Param('id') id: string,
    @Body() dto: UpdateActiveStatusDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.productsService.setCategoryStatus(id, dto, userId);
  }
}

@ApiTags('Products and SKUs')
@ApiBearerAuth('bearer-jwt')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get('summary')
  @RequirePermissions('PRODUCTS:VIEW')
  @ApiOperation({ summary: 'Product, active SKU, pricing-coverage and inventory availability counts' })
  getSummary() {
    return this.productsService.getSummary();
  }

  @Get('export/excel')
  @RequirePermissions('PRODUCTS:EXPORT')
  @ApiOperation({ summary: 'Export the filtered catalogue to Excel' })
  async exportExcel(@Query() query: ProductQueryDto, @Res() res: Response) {
    const buffer = await this.productsService.exportExcel(query);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="DAMIRA_Products_${Date.now()}.xlsx"`);
    res.send(buffer);
  }

  @Get('export/csv')
  @RequirePermissions('PRODUCTS:EXPORT')
  @ApiOperation({ summary: 'Export the filtered catalogue to CSV' })
  async exportCsv(@Query() query: ProductQueryDto, @Res() res: Response) {
    const csv = await this.productsService.exportCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="DAMIRA_Products_${Date.now()}.csv"`);
    res.send(csv);
  }

  @Get('sales-channels')
  @RequirePermissions('PRODUCTS:VIEW_PRICING')
  @ApiOperation({ summary: 'List active sales channels for SKU pricing' })
  getSalesChannels() {
    return this.productsService.getSalesChannels();
  }

  @Get()
  @RequirePermissions('PRODUCTS:VIEW')
  @ApiOperation({ summary: 'Search and paginate products by category and status' })
  findAll(@Query() query: ProductQueryDto) {
    return this.productsService.findAll(query);
  }

  @Post()
  @RequirePermissions('PRODUCTS:CREATE')
  @ApiOperation({ summary: 'Create a product catalogue record' })
  create(@Body() dto: CreateProductDto, @CurrentUser('id') userId: string) {
    return this.productsService.create(dto, userId);
  }

  @Get('variants/:variantId/prices')
  @RequirePermissions('PRODUCTS:VIEW_PRICING')
  @ApiOperation({ summary: 'View SKU price tiers and price history' })
  getPriceHistory(@Param('variantId') variantId: string) {
    return this.productsService.getPriceHistory(variantId);
  }

  @Post('variants/:variantId/prices')
  @RequirePermissions('PRODUCTS:MANAGE_PRICING')
  @ApiOperation({ summary: 'Add an effective-dated SKU price tier' })
  createPrice(
    @Param('variantId') variantId: string,
    @Body() dto: CreateProductVariantPriceDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.productsService.createPrice(variantId, dto, userId);
  }

  @Get('variants/:variantId/effective-price')
  @RequirePermissions('PRODUCTS:VIEW_PRICING')
  @ApiOperation({ summary: 'Resolve a SKU price by quantity, channel and customer' })
  getEffectivePrice(
    @Param('variantId') variantId: string,
    @Query('quantity') quantity = '1',
    @Query('channelId') channelId?: string,
    @Query('customerId') customerId?: string,
    @Query('priceType') priceType?: ProductPriceType,
  ) {
    return this.productsService.getEffectivePrice(variantId, {
      quantity: Number(quantity),
      channelId,
      customerId,
      priceType,
    });
  }

  @Post(':id/attributes')
  @RequirePermissions('PRODUCTS:EDIT')
  @ApiOperation({ summary: 'Define a flexible variant attribute for a product' })
  createAttribute(
    @Param('id') id: string,
    @Body() dto: CreateProductAttributeDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.productsService.createAttribute(id, dto, userId);
  }

  @Post(':id/variants')
  @RequirePermissions('PRODUCTS:CREATE')
  @ApiOperation({ summary: 'Create a sellable SKU variant for a product' })
  createVariant(
    @Param('id') id: string,
    @Body() dto: CreateProductVariantDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.productsService.createVariant(id, dto, userId);
  }

  @Put('variants/:variantId')
  @RequirePermissions('PRODUCTS:EDIT')
  @ApiOperation({ summary: 'Update a variant SKU and its configured attributes' })
  updateVariant(
    @Param('variantId') variantId: string,
    @Body() dto: UpdateProductVariantDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.productsService.updateVariant(variantId, dto, userId);
  }

  @Patch('variants/:variantId/status')
  @RequirePermissions('PRODUCTS:EDIT')
  @ApiOperation({ summary: 'Activate or deactivate a SKU variant' })
  setVariantStatus(
    @Param('variantId') variantId: string,
    @Body() dto: UpdateActiveStatusDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.productsService.setVariantStatus(variantId, dto, userId);
  }

  @Get(':id')
  @RequirePermissions('PRODUCTS:VIEW')
  @ApiOperation({ summary: 'Get product details, variants and flexible attributes' })
  findById(@Param('id') id: string) {
    return this.productsService.findById(id);
  }

  @Put(':id')
  @RequirePermissions('PRODUCTS:EDIT')
  @ApiOperation({ summary: 'Update product catalogue information' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.productsService.update(id, dto, userId);
  }

  @Patch(':id/status')
  @RequirePermissions('PRODUCTS:EDIT')
  @ApiOperation({ summary: 'Activate or deactivate a product' })
  setStatus(
    @Param('id') id: string,
    @Body() dto: UpdateActiveStatusDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.productsService.setProductStatus(id, dto, userId);
  }

  @Patch(':id/archive')
  @RequirePermissions('PRODUCTS:EDIT')
  @ApiOperation({ summary: 'Archive a product while preserving historical order and audit records' })
  archive(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.productsService.archive(id, userId);
  }

  @Post(':id/duplicate')
  @RequirePermissions('PRODUCTS:CREATE')
  @ApiOperation({ summary: 'Duplicate a product and all sellable SKU definitions without copying stock balances' })
  duplicate(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.productsService.duplicate(id, userId);
  }
}
