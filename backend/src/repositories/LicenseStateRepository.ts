import type { PrismaClient } from '@prisma/client';
import type { LicenseHeartbeatStatus } from '@open-tms/shared';

/** The licence state is a single instance-wide row, not tenant data. */
const SINGLETON_ID = 1;

export interface LicenseStateRecord {
  instanceSecret: string;
  token: string | null;
  licenseId: string | null;
  activatedAt: Date | null;
  lastHeartbeatAt: Date | null;
  heartbeatStatus: string | null;
}

export interface ILicenseStateRepository {
  get(): Promise<LicenseStateRecord | null>;
  ensure(instanceSecret: string): Promise<LicenseStateRecord>;
  saveActivation(input: { token: string; licenseId: string; at: Date }): Promise<void>;
  recordHeartbeat(input: { status: LicenseHeartbeatStatus; at: Date; token: string | null }): Promise<void>;
}

export class LicenseStateRepository implements ILicenseStateRepository {
  constructor(private readonly prisma: PrismaClient) {}

  get(): Promise<LicenseStateRecord | null> {
    return this.prisma.licenseState.findUnique({ where: { id: SINGLETON_ID } });
  }

  /** Creates the row on first boot. An existing row, including its secret, is returned untouched. */
  ensure(instanceSecret: string): Promise<LicenseStateRecord> {
    return this.prisma.licenseState.upsert({
      where: { id: SINGLETON_ID },
      update: {},
      create: { id: SINGLETON_ID, instanceSecret },
    });
  }

  async saveActivation(input: { token: string; licenseId: string; at: Date }): Promise<void> {
    await this.prisma.licenseState.update({
      where: { id: SINGLETON_ID },
      data: {
        token: input.token,
        licenseId: input.licenseId,
        activatedAt: input.at,
        lastHeartbeatAt: input.at,
        heartbeatStatus: 'active',
      },
    });
  }

  async recordHeartbeat(input: { status: LicenseHeartbeatStatus; at: Date; token: string | null }): Promise<void> {
    await this.prisma.licenseState.update({
      where: { id: SINGLETON_ID },
      data: {
        heartbeatStatus: input.status,
        lastHeartbeatAt: input.at,
        ...(input.token ? { token: input.token } : {}),
      },
    });
  }
}
