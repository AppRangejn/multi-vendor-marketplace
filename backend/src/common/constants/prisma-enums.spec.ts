import * as PrismaEnums from '#generated/prisma/enums.js';
import {
  AUCTION_STATUS,
  AUTH_PROVIDER,
  DISPUTE_RESOLUTION,
  DISPUTE_STATUS,
  LEDGER_ENTRY_TYPE,
  ORDER_STATUS,
  PAYMENT_STATUS,
  PAYOUT_STATUS,
  PRODUCT_STATUS,
  PRODUCT_TYPE,
  ROLE,
  SELLER_APPLICATION_STATUS,
  SELLER_ORDER_STATUS,
} from './index.js';

const pairs: [string, Record<string, string>, Record<string, string>][] = [
  ['Role', ROLE, PrismaEnums.Role],
  ['AuthProvider', AUTH_PROVIDER, PrismaEnums.AuthProvider],
  [
    'SellerApplicationStatus',
    SELLER_APPLICATION_STATUS,
    PrismaEnums.SellerApplicationStatus,
  ],
  ['ProductType', PRODUCT_TYPE, PrismaEnums.ProductType],
  ['ProductStatus', PRODUCT_STATUS, PrismaEnums.ProductStatus],
  ['AuctionStatus', AUCTION_STATUS, PrismaEnums.AuctionStatus],
  ['OrderStatus', ORDER_STATUS, PrismaEnums.OrderStatus],
  ['SellerOrderStatus', SELLER_ORDER_STATUS, PrismaEnums.SellerOrderStatus],
  ['PaymentStatus', PAYMENT_STATUS, PrismaEnums.PaymentStatus],
  ['LedgerEntryType', LEDGER_ENTRY_TYPE, PrismaEnums.LedgerEntryType],
  ['PayoutStatus', PAYOUT_STATUS, PrismaEnums.PayoutStatus],
  ['DisputeStatus', DISPUTE_STATUS, PrismaEnums.DisputeStatus],
  ['DisputeResolution', DISPUTE_RESOLUTION, PrismaEnums.DisputeResolution],
];

describe('constants mirror Prisma enums', () => {
  it.each(pairs)('%s', (_name, constant, prismaEnum) => {
    expect(Object.values(constant).sort()).toEqual(
      Object.values(prismaEnum).sort(),
    );
  });
});
