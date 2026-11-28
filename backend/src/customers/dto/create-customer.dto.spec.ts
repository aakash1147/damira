import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateCustomerAddressDto, CreateCustomerDto } from './create-customer.dto';

describe('CreateCustomerDto', () => {
  const requiredCustomerFields = {
    customerTypeId: 'type-1',
    firstName: 'Akash',
    lastName: 'Gupta',
    mobile: '7094419999',
  };

  it('accepts empty optional GSTIN and PAN values', () => {
    const dto = plainToInstance(CreateCustomerDto, {
      ...requiredCustomerFields,
      gstin: '',
      pan: '',
    });

    expect(
      validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).toHaveLength(0);
  });

  it('continues validating non-empty GSTIN and PAN values', () => {
    const dto = plainToInstance(CreateCustomerDto, {
      ...requiredCustomerFields,
      gstin: 'invalid',
      pan: 'invalid',
    });

    expect(validateSync(dto).map((error) => error.property)).toEqual(
      expect.arrayContaining(['gstin', 'pan']),
    );
  });
});

describe('CreateCustomerAddressDto', () => {
  it.each([null, ''])('accepts a blank country to be inferred from the selected state', (countryId) => {
    const dto = plainToInstance(CreateCustomerAddressDto, {
      addressTypeId: 'type-1',
      addressLabel: 'Home',
      addressLine1: 'N2 601 Eros Sampoorana',
      countryId,
      stateId: 'state-1',
      cityId: 'city-1',
      postalCode: '201318',
    });

    expect(
      validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).toHaveLength(0);
  });
});
