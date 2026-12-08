import { ERROR_CODE, ROLE } from '#common/constants/index.js';
import { Prisma, type SellerProfile } from '#generated/prisma/client.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { SellerProfilesRepository } from '../repositories/seller-profiles.repository.js';
import { SellersService } from './sellers.service.js';

const profile = (overrides: Partial<SellerProfile> = {}): SellerProfile => ({
  userId: 'user-1',
  storeName: 'Gadget Hub',
  description: null,
  status: 'PENDING',
  rejectReason: null,
  reviewedById: null,
  reviewedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

function setup() {
  const repo = {
    findByUserId: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue(profile()),
    resubmit: vi.fn().mockResolvedValue(true),
    review: vi.fn().mockResolvedValue(true),
  };
  const tx = {
    user: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ roles: [ROLE.CUSTOMER] }),
      update: vi.fn(),
    },
  };
  const prisma = {
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const outbox = { append: vi.fn() };
  const service = new SellersService(
    prisma as unknown as PrismaService,
    repo as unknown as SellerProfilesRepository,
    outbox as unknown as OutboxWriter,
  );
  return { service, repo, tx, outbox };
}

const dto = { storeName: 'Gadget Hub', description: 'Phones' };

describe('SellersService', () => {
  describe('apply', () => {
    it('creates a pending application', async () => {
      const { service, repo } = setup();
      await expect(service.apply('user-1', dto)).resolves.toMatchObject({
        status: 'PENDING',
      });
      expect(repo.create).toHaveBeenCalledWith('user-1', {
        storeName: 'Gadget Hub',
        description: 'Phones',
      });
    });

    it.each(['PENDING', 'APPROVED'] as const)(
      'rejects a second application while one is %s',
      async (status) => {
        const { service, repo } = setup();
        repo.findByUserId.mockResolvedValue(profile({ status }));
        await expect(service.apply('user-1', dto)).rejects.toMatchObject({
          code: ERROR_CODE.SELLER_APPLICATION_EXISTS,
        });
        expect(repo.create).not.toHaveBeenCalled();
      },
    );

    it('lets a rejected applicant resubmit', async () => {
      const { service, repo } = setup();
      repo.findByUserId
        .mockResolvedValueOnce(profile({ status: 'REJECTED' }))
        .mockResolvedValueOnce(profile());
      await expect(service.apply('user-1', dto)).resolves.toMatchObject({
        status: 'PENDING',
      });
      expect(repo.resubmit).toHaveBeenCalled();
    });

    it('maps a taken store name to STORE_NAME_TAKEN', async () => {
      const { service, repo } = setup();
      repo.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      await expect(service.apply('user-1', dto)).rejects.toMatchObject({
        code: ERROR_CODE.STORE_NAME_TAKEN,
      });
    });
  });

  describe('moderation', () => {
    it('approves, grants the SELLER role and publishes seller.approved', async () => {
      const { service, repo, tx, outbox } = setup();
      repo.findByUserId.mockResolvedValue(profile({ status: 'APPROVED' }));

      await expect(service.approve('admin-1', 'user-1')).resolves.toMatchObject(
        {
          status: 'APPROVED',
        },
      );
      expect(repo.review).toHaveBeenCalledWith(
        'user-1',
        { status: 'APPROVED', reviewedById: 'admin-1', rejectReason: null },
        tx,
      );
      expect(tx.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { roles: [ROLE.CUSTOMER, ROLE.SELLER] },
      });
      expect(outbox.append).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          type: 'seller.approved',
          aggregateId: 'user-1',
        }),
      );
    });

    it('rejects with a reason and publishes seller.rejected', async () => {
      const { service, repo, tx, outbox } = setup();
      repo.findByUserId.mockResolvedValue(
        profile({ status: 'REJECTED', rejectReason: 'No documents' }),
      );
      await service.reject('admin-1', 'user-1', { reason: 'No documents' });
      expect(tx.user.update).not.toHaveBeenCalled();
      expect(outbox.append).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          type: 'seller.rejected',
          payload: { sellerId: 'user-1', reason: 'No documents' },
        }),
      );
    });

    it('refuses to review an application that is no longer pending', async () => {
      const { service, repo, outbox } = setup();
      repo.review.mockResolvedValue(false);
      repo.findByUserId.mockResolvedValue(profile({ status: 'APPROVED' }));
      await expect(service.approve('admin-1', 'user-1')).rejects.toMatchObject({
        code: ERROR_CODE.INVALID_STATUS_TRANSITION,
      });
      expect(outbox.append).not.toHaveBeenCalled();
    });

    it('answers 404 for a missing application', async () => {
      const { service, repo } = setup();
      repo.review.mockResolvedValue(false);
      await expect(service.approve('admin-1', 'user-1')).rejects.toMatchObject({
        code: ERROR_CODE.NOT_FOUND,
      });
    });

    it('forbids admins from moderating their own application', async () => {
      const { service, repo } = setup();
      await expect(service.approve('user-1', 'user-1')).rejects.toMatchObject({
        code: ERROR_CODE.SELF_MODERATION_FORBIDDEN,
      });
      expect(repo.review).not.toHaveBeenCalled();
    });
  });
});
