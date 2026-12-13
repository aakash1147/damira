import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import {
  ConfirmExpenseDto,
  CreateExpenseCategoryDto,
  CreateExpenseDto,
  CreateRecurringExpenseDto,
  ExpenseQueryDto,
  UpdateExpenseCategoryDto,
  UpdateExpenseCategoryStatusDto,
  UpdateExpenseDto,
  UpdateRecurringExpenseDto,
} from './dto/expense.dto';
import { ExpensesService } from './expenses.service';

const uploadStorage = diskStorage({
  destination: (_req, _file, cb) => {
    const directory = path.join(process.cwd(), 'uploads', 'expenses');
    fs.mkdirSync(directory, { recursive: true });
    cb(null, directory);
  },
  filename: (_req, file, cb) => {
    const safeName = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeName}`);
  },
});

function expenseFileInterceptor() {
  return FileInterceptor('file', {
    storage: uploadStorage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
      cb(allowed.includes(file.mimetype) ? null : new BadRequestException('Only JPG, PNG, WebP, or PDF receipts are allowed.'), allowed.includes(file.mimetype));
    },
  });
}

@ApiTags('Expense Categories')
@ApiBearerAuth('bearer-jwt')
@Controller('expense-categories')
export class ExpenseCategoriesController {
  constructor(private readonly service: ExpensesService) {}

  @Get()
  @RequirePermissions('EXPENSES:VIEW', 'EXPENSES:MANAGE_CATEGORIES')
  findAll(@Query('includeInactive') includeInactive = 'false') {
    return this.service.findCategories(includeInactive === 'true');
  }

  @Post()
  @RequirePermissions('EXPENSES:MANAGE_CATEGORIES')
  create(@Body() dto: CreateExpenseCategoryDto, @CurrentUser('id') userId: string) {
    return this.service.createCategory(dto, userId);
  }

  @Put(':id')
  @RequirePermissions('EXPENSES:MANAGE_CATEGORIES')
  update(@Param('id') id: string, @Body() dto: UpdateExpenseCategoryDto, @CurrentUser('id') userId: string) {
    return this.service.updateCategory(id, dto, userId);
  }

  @Patch(':id/status')
  @RequirePermissions('EXPENSES:MANAGE_CATEGORIES')
  setStatus(@Param('id') id: string, @Body() dto: UpdateExpenseCategoryStatusDto, @CurrentUser('id') userId: string) {
    return this.service.setCategoryStatus(id, dto.isActive, userId);
  }
}

@ApiTags('Expense Manager')
@ApiBearerAuth('bearer-jwt')
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly service: ExpensesService) {}

  @Get('summary')
  @RequirePermissions('EXPENSES:VIEW')
  getSummary(@Query('year') year?: string) {
    return this.service.getSummary(year ? Number(year) : undefined);
  }

  @Get('reports/monthly')
  @RequirePermissions('EXPENSES:VIEW', 'EXPENSES:EXPORT')
  monthlyReport(@Query() query: ExpenseQueryDto) {
    return this.service.monthlyReport(query);
  }

  @Get('reports/yearly')
  @RequirePermissions('EXPENSES:VIEW', 'EXPENSES:EXPORT')
  yearlyReport(@Query() query: ExpenseQueryDto) {
    return this.service.yearlyReport(query);
  }

  @Get('export/excel')
  @RequirePermissions('EXPENSES:EXPORT')
  async exportExcel(@Query() query: ExpenseQueryDto, @Res() res: Response) {
    const buffer = await this.service.exportExcel(query);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="DAMIRA_Expenses_${Date.now()}.xlsx"`);
    res.send(buffer);
  }

  @Get('export/csv')
  @RequirePermissions('EXPENSES:EXPORT')
  async exportCsv(@Query() query: ExpenseQueryDto, @Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="DAMIRA_Expenses_${Date.now()}.csv"`);
    res.send(await this.service.exportCsv(query));
  }

  @Get(':id/attachment')
  @RequirePermissions('EXPENSES:VIEW')
  async attachment(@Param('id') id: string, @Res() res: Response) {
    const expense = await this.service.findById(id);
    if (!expense.attachmentPath) throw new BadRequestException('This expense does not have an attachment.');
    const absolutePath = path.resolve(process.cwd(), expense.attachmentPath);
    if (!fs.existsSync(absolutePath)) throw new BadRequestException('The attached receipt could not be found.');
    res.setHeader('Content-Type', expense.attachmentMimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${expense.attachmentName || path.basename(absolutePath)}"`);
    res.sendFile(absolutePath);
  }

  @Get()
  @RequirePermissions('EXPENSES:VIEW')
  findAll(@Query() query: ExpenseQueryDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('EXPENSES:VIEW')
  findById(@Param('id') id: string) {
    return this.service.findById(id);
  }

  @Post()
  @RequirePermissions('EXPENSES:CREATE')
  @UseInterceptors(expenseFileInterceptor())
  @ApiConsumes('multipart/form-data')
  create(@Body() dto: CreateExpenseDto, @UploadedFile() file: Express.Multer.File | undefined, @CurrentUser('id') userId: string) {
    return this.service.create(dto, userId, file);
  }

  @Put(':id')
  @RequirePermissions('EXPENSES:EDIT')
  @UseInterceptors(expenseFileInterceptor())
  @ApiConsumes('multipart/form-data')
  update(@Param('id') id: string, @Body() dto: UpdateExpenseDto, @UploadedFile() file: Express.Multer.File | undefined, @CurrentUser('id') userId: string) {
    return this.service.update(id, dto, userId, file);
  }

  @Post(':id/confirm')
  @RequirePermissions('EXPENSES:EDIT')
  confirm(@Param('id') id: string, @Body() dto: ConfirmExpenseDto, @CurrentUser('id') userId: string) {
    return this.service.confirm(id, dto, userId);
  }

  @Delete(':id')
  @RequirePermissions('EXPENSES:DELETE')
  remove(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.service.remove(id, userId);
  }
}

@ApiTags('Recurring Expenses')
@ApiBearerAuth('bearer-jwt')
@Controller('recurring-expenses')
export class RecurringExpensesController {
  constructor(private readonly service: ExpensesService) {}

  @Get()
  @RequirePermissions('EXPENSES:VIEW', 'EXPENSES:MANAGE_RECURRING')
  findAll() {
    return this.service.generateDueExpenses().then(() => this.service.findRecurring());
  }

  @Post()
  @RequirePermissions('EXPENSES:MANAGE_RECURRING')
  create(@Body() dto: CreateRecurringExpenseDto, @CurrentUser('id') userId: string) {
    return this.service.createRecurring(dto, userId);
  }

  @Put(':id')
  @RequirePermissions('EXPENSES:MANAGE_RECURRING')
  update(@Param('id') id: string, @Body() dto: UpdateRecurringExpenseDto, @CurrentUser('id') userId: string) {
    return this.service.updateRecurring(id, dto, userId);
  }

  @Patch(':id/status')
  @RequirePermissions('EXPENSES:MANAGE_RECURRING')
  setStatus(@Param('id') id: string, @Body() body: { isActive: boolean }, @CurrentUser('id') userId: string) {
    return this.service.setRecurringStatus(id, body.isActive, userId);
  }

  @Post(':id/confirm')
  @RequirePermissions('EXPENSES:MANAGE_RECURRING', 'EXPENSES:EDIT')
  confirm(@Param('id') id: string, @Body() dto: ConfirmExpenseDto, @CurrentUser('id') userId: string) {
    return this.service.confirmRecurring(id, dto, userId);
  }
}
