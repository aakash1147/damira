import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateActiveStatusDto } from './product.dto';

describe('UpdateActiveStatusDto', () => {
  it('transforms the string false without coercing it to true', () => {
    const dto = plainToInstance(UpdateActiveStatusDto, { isActive: 'false' });

    expect(dto.isActive).toBe(false);
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('rejects an invalid status value', () => {
    const dto = plainToInstance(UpdateActiveStatusDto, { isActive: 'disabled' });

    expect(validateSync(dto).some((error) => error.property === 'isActive')).toBe(true);
  });
});
