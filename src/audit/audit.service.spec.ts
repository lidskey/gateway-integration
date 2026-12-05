import { AuditAction } from './audit-action.enum.js';
import { AuditService } from './audit.service.js';
import { AuditLog } from './entities/audit-log.entity.js';
import type { Repository } from 'typeorm';

describe('AuditService', () => {
  const repo = {
    create: vi.fn((data: Partial<AuditLog>) => data),
    save: vi.fn(),
  };
  const service = new AuditService(repo as unknown as Repository<AuditLog>);

  beforeEach(() => {
    repo.save.mockReset().mockResolvedValue({});
  });

  it('grava o evento com o autor, o recurso e o IP', async () => {
    await service.record({
      action: AuditAction.TRANSACTION_REFUNDED,
      actor: { id: 1, role: 'ADMIN' },
      resourceType: 'transaction',
      resourceId: 'tx-1',
      ip: '::1',
      metadata: { from: 'paid', to: 'refunded' },
    });
    expect(repo.create).toHaveBeenCalledWith({
      action: AuditAction.TRANSACTION_REFUNDED,
      actorId: 1,
      actorRole: 'ADMIN',
      resourceType: 'transaction',
      resourceId: 'tx-1',
      ip: '::1',
      metadata: { from: 'paid', to: 'refunded' },
    });
  });

  it('evento anônimo fica sem autor', async () => {
    await service.record({ action: AuditAction.LOGIN_FAILED, ip: '::1' });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: null,
        actorRole: null,
        resourceId: null,
      }),
    );
  });

  it('falha ao gravar não derruba a operação principal', async () => {
    repo.save.mockRejectedValue(new Error('banco fora do ar'));
    await expect(
      service.record({ action: AuditAction.LOGIN_SUCCESS }),
    ).resolves.toBeUndefined();
  });
});
