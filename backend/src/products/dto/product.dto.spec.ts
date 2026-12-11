import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateEmbeddedProductVariantDto, UpdateActiveStatusDto } from './product.dto';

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

describe('CreateEmbeddedProductVariantDto', () => {
  it('accepts and transforms a non-negative discount', () => {
    const dto = plainToInstance(CreateEmbeddedProductVariantDto, {
      name: 'Pack',
      sku: 'SKU-1',
      discount: '12.5',
    });

    expect(dto.discount).toBe(12.5);
    expect(
      validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).toHaveLength(0);
  });

  it('rejects a negative discount', () => {
    const dto = plainToInstance(CreateEmbeddedProductVariantDto, {
      name: 'Pack',
      sku: 'SKU-1',
      discount: -1,
    });

    expect(validateSync(dto).some((error) => error.property === 'discount')).toBe(true);
  });
});
