import 'reflect-metadata';
import { PERMISSIONS_KEY, ANY_PERMISSIONS_KEY } from '@/common/decorators/permissions.decorator';
import { CategoriesController, BrandsController, ProductsController } from './products/products.module';
import { DashboardController } from './dashboard/dashboard.module';
import { FilesController } from './files/files.module';

/** Regression: these endpoints used to carry no permission metadata, i.e. any logged-in user could call them. */
const required = (ctrl: any, method: string): string[] => {
  const h = ctrl.prototype[method];
  return [...(Reflect.getMetadata(PERMISSIONS_KEY, h) ?? []), ...(Reflect.getMetadata(ANY_PERMISSIONS_KEY, h) ?? [])];
};

describe('endpoint permission metadata', () => {
  const cases: [string, any, string, string[]][] = [
    ['categories create', CategoriesController, 'create', ['products:create']],
    ['categories list', CategoriesController, 'findAll', ['products:read']],
    ['categories delete', CategoriesController, 'remove', ['products:delete']],
    ['brands create', BrandsController, 'create', ['products:create']],
    ['brands list', BrandsController, 'findAll', ['products:read']],
    ['brands update', BrandsController, 'update', ['products:update']],
    ['brands delete', BrandsController, 'remove', ['products:delete']],
    ['products seed-variants', ProductsController, 'seedVariants', ['products:update']],
    ['files delete', FilesController, 'remove', ['products:update', 'products:delete']],
  ];
  it.each(cases)('%s requires %j', (_n, ctrl, method, expected) => {
    expect(required(ctrl, method)).toEqual(expect.arrayContaining(expected));
  });

  it.each(['getOverview', 'getRevenueChart', 'getTopProducts', 'getTopCustomers', 'getSalesByCategory'])(
    'dashboard %s needs reports:read or sales:read',
    (method) => {
      expect(required(DashboardController, method)).toEqual(expect.arrayContaining(['reports:read', 'sales:read']));
    },
  );

  it.each(['upload', 'findAll', 'findOne', 'remove'])('files %s is no longer open to every logged-in user', (method) => {
    expect(required(FilesController, method).length).toBeGreaterThan(0);
  });
});
