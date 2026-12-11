import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { InventoryModule } from '../inventory/inventory.module';

@Module({
  imports: [AuditLogsModule, InventoryModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
