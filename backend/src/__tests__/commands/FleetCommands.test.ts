import { CreateTrailerCommandHandler, CREATE_TRAILER } from '../../commands/trailers/CreateTrailerCommand';
import { UpdateTrailerCommandHandler, UPDATE_TRAILER } from '../../commands/trailers/UpdateTrailerCommand';
import { ArchiveTrailerCommandHandler, ARCHIVE_TRAILER } from '../../commands/trailers/ArchiveTrailerCommand';
import { CreateVehicleDocumentCommandHandler, CREATE_VEHICLE_DOCUMENT } from '../../commands/vehicleDocuments/CreateVehicleDocumentCommand';
import { DeleteVehicleDocumentCommandHandler, DELETE_VEHICLE_DOCUMENT } from '../../commands/vehicleDocuments/DeleteVehicleDocumentCommand';
import { EVENT_TYPES } from '../../events/eventTypes';
import { createTestCommand, mockEventBus } from '../helpers/testUtils';

const baseTrailer = {
  id: 'tr-1',
  orgId: 'test-org',
  carrierId: null,
  plate: 'AB-123-CD',
  type: 'semi',
  capacityKg: null,
  archived: false,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const baseDocument = {
  id: 'doc-1',
  orgId: 'test-org',
  type: 'visite_technique',
  expiresAt: new Date('2027-01-01'),
  fileUrl: null,
  notes: null,
  vehicleId: 'veh-1',
  trailerId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockTx = {
  trailer: {
    create: jest.fn().mockResolvedValue(baseTrailer),
    update: jest.fn().mockResolvedValue(baseTrailer),
    findFirst: jest.fn().mockImplementation(({ where }: any) =>
      Promise.resolve(where.id === baseTrailer.id && where.orgId === baseTrailer.orgId ? baseTrailer : null),
    ),
  },
  vehicleDocument: {
    create: jest.fn().mockResolvedValue(baseDocument),
    delete: jest.fn().mockResolvedValue(baseDocument),
    findFirst: jest.fn().mockImplementation(({ where }: any) =>
      Promise.resolve(where.id === baseDocument.id && where.orgId === baseDocument.orgId ? baseDocument : null),
    ),
  },
  domainEventLog: { create: jest.fn().mockResolvedValue({}) },
} as any;

const mockPrisma = {
  $transaction: jest.fn((fn: Function) => fn(mockTx)),
  domainEventLog: { findFirst: jest.fn().mockResolvedValue(null) },
} as any;

describe('Fleet command handlers', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('CreateTrailerCommandHandler', () => {
    it('creates a trailer and emits TRAILER_CREATED', async () => {
      const { bus } = mockEventBus();
      const handler = new CreateTrailerCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(CREATE_TRAILER, { plate: 'AB-123-CD' }));
      expect(result.success).toBe(true);
      expect(result.events).toHaveLength(1);
      expect(result.events[0].type).toBe(EVENT_TYPES.TRAILER_CREATED);
      expect(result.events[0].entityType).toBe('trailer');
      expect(mockTx.trailer.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ orgId: 'test-org', plate: 'AB-123-CD', type: 'semi' }),
      }));
    });
  });

  describe('UpdateTrailerCommandHandler', () => {
    it('updates a trailer and emits TRAILER_UPDATED', async () => {
      const { bus } = mockEventBus();
      const handler = new UpdateTrailerCommandHandler(mockPrisma, bus);
      const result = await handler.execute(
        createTestCommand(UPDATE_TRAILER, { id: 'tr-1', plate: 'EF-456-GH' }),
      );
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.TRAILER_UPDATED);
      expect(mockTx.trailer.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'tr-1', orgId: 'test-org' },
      }));
    });

    it('treats another org\'s trailer as not found', async () => {
      const { bus } = mockEventBus();
      const handler = new UpdateTrailerCommandHandler(mockPrisma, bus);
      const result = await handler.execute(
        createTestCommand(UPDATE_TRAILER, { id: 'tr-1', plate: 'HIJACK' }, { orgId: 'other-org' }),
      );
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/not found/);
      expect(result.events).toHaveLength(0);
      expect(mockTx.trailer.update).not.toHaveBeenCalled();
    });
  });

  describe('ArchiveTrailerCommandHandler', () => {
    it('archives a trailer and emits TRAILER_ARCHIVED', async () => {
      const { bus } = mockEventBus();
      const handler = new ArchiveTrailerCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(ARCHIVE_TRAILER, { id: 'tr-1' }));
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.TRAILER_ARCHIVED);
    });

    it('treats another org\'s trailer as not found', async () => {
      const { bus } = mockEventBus();
      const handler = new ArchiveTrailerCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(ARCHIVE_TRAILER, { id: 'tr-1' }, { orgId: 'other-org' }));
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/not found/);
      expect(mockTx.trailer.update).not.toHaveBeenCalled();
    });
  });

  describe('CreateVehicleDocumentCommandHandler', () => {
    it('creates a document and emits VEHICLE_DOCUMENT_CREATED', async () => {
      const { bus } = mockEventBus();
      const handler = new CreateVehicleDocumentCommandHandler(mockPrisma, bus);
      const result = await handler.execute(
        createTestCommand(CREATE_VEHICLE_DOCUMENT, {
          type: 'visite_technique',
          expiresAt: '2027-01-01T00:00:00.000Z',
          vehicleId: 'veh-1',
        }),
      );
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.VEHICLE_DOCUMENT_CREATED);
      expect(mockTx.vehicleDocument.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ orgId: 'test-org', type: 'visite_technique', vehicleId: 'veh-1' }),
      }));
    });

    it('requires a vehicle or a trailer', async () => {
      const { bus } = mockEventBus();
      const handler = new CreateVehicleDocumentCommandHandler(mockPrisma, bus);
      const result = await handler.execute(
        createTestCommand(CREATE_VEHICLE_DOCUMENT, { type: 'assurance', expiresAt: '2027-01-01T00:00:00.000Z' }),
      );
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/vehicle or a trailer/i);
      expect(mockTx.vehicleDocument.create).not.toHaveBeenCalled();
    });
  });

  describe('DeleteVehicleDocumentCommandHandler', () => {
    it('deletes a document and emits VEHICLE_DOCUMENT_DELETED', async () => {
      const { bus } = mockEventBus();
      const handler = new DeleteVehicleDocumentCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(DELETE_VEHICLE_DOCUMENT, { id: 'doc-1' }));
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.VEHICLE_DOCUMENT_DELETED);
      expect(mockTx.vehicleDocument.delete).toHaveBeenCalledWith({ where: { id: 'doc-1', orgId: 'test-org' } });
    });

    it('treats another org\'s document as not found', async () => {
      const { bus } = mockEventBus();
      const handler = new DeleteVehicleDocumentCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(DELETE_VEHICLE_DOCUMENT, { id: 'doc-1' }, { orgId: 'other-org' }));
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/not found/);
      expect(mockTx.vehicleDocument.delete).not.toHaveBeenCalled();
    });
  });
});
