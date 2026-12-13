import { Module } from '@nestjs/common';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { PrismaModule } from '../database/prisma.module';
import { ExpenseCategoriesController, ExpensesController, RecurringExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';

@Module({
  imports: [PrismaModule, AuditLogsModule],
  controllers: [ExpenseCategoriesController, ExpensesController, RecurringExpensesController],
  providers: [ExpensesService],
  exports: [ExpensesService],
})
export class ExpensesModule {}
