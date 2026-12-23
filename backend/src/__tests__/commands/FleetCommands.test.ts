import { CreateTrailerCommandHandler, CREATE_TRAILER } from '../../commands/trailers/CreateTrailerCommand';
import { UpdateTrailerCommandHandler, UPDATE_TRAILER } from '../../commands/trailers/UpdateTrailerCommand';
import { ArchiveTrailerCommandHandler, ARCHIVE_TRAILER } from '../../commands/trailers/ArchiveTrailerCommand';
import { CreateVehicleDocumentCommandHandler, CREATE_VEHICLE_DOCUMENT } from '../../commands/vehicleDocuments/CreateVehicleDocumentCommand';
import { DeleteVehicleDocumentCommandHandler, DELETE_VEHICLE_DOCUMENT } from '../../commands/vehicleDocuments/DeleteVehicleDocumentCommand';
import { CreateFuelRecordCommandHandler, CREATE_FUEL_RECORD } from '../../commands/fuelRecords/CreateFuelRecordCommand';
import { DeleteFuelRecordCommandHandler, DELETE_FUEL_RECORD } from '../../commands/fuelRecords/DeleteFuelRecordCommand';
import { CreateOilChangeCommandHandler, CREATE_OIL_CHANGE } from '../../commands/oilChanges/CreateOilChangeCommand';
import { DeleteOilChangeCommandHandler, DELETE_OIL_CHANGE } from '../../commands/oilChanges/DeleteOilChangeCommand';
import { CreateFuelExpenseCommandHandler, CREATE_FUEL_EXPENSE } from '../../commands/fuelExpenses/CreateFuelExpenseCommand';
import { DeleteFuelExpenseCommandHandler, DELETE_FUEL_EXPENSE } from '../../commands/fuelExpenses/DeleteFuelExpenseCommand';
import { CreateTankMovementCommandHandler, CREATE_TANK_MOVEMENT } from '../../commands/tankMovements/CreateTankMovementCommand';
import { DeleteTankMovementCommandHandler, DELETE_TANK_MOVEMENT } from '../../commands/tankMovements/DeleteTankMovementCommand';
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

const baseFuelRecord = {
  id: 'fuel-1', orgId: 'test-org', vehicleId: 'veh-1', driverId: null, shipmentId: null,
  departureDate: new Date(), kmStart: 1000, kmEnd: 1300, dieselLitres: 90, adBlueLitres: 4,
  notes: null, createdAt: new Date(), updatedAt: new Date(),
};

const baseOilChange = {
  id: 'oil-1', orgId: 'test-org', vehicleId: 'veh-1', date: new Date(), kmAtChange: 20000,
  oilKm: null, elements: { oilFilter: true }, nextDueKm: 30000, nextDueDate: null, note: null,
  createdAt: new Date(), updatedAt: new Date(),
};

const mockTx = {
  vehicle: {
    findFirst: jest.fn().mockImplementation(({ where }: any) =>
      Promise.resolve(where.id === 'veh-1' && where.orgId === 'test-org' ? { id: 'veh-1' } : null),
    ),
  },
  fuelRecord: {
    create: jest.fn().mockResolvedValue(baseFuelRecord),
    findFirst: jest.fn().mockImplementation(({ where }: any) =>
      Promise.resolve(where.id === baseFuelRecord.id && where.orgId === baseFuelRecord.orgId ? baseFuelRecord : null),
    ),
    delete: jest.fn().mockResolvedValue(baseFuelRecord),
  },
  oilChange: {
    create: jest.fn().mockResolvedValue(baseOilChange),
    findFirst: jest.fn().mockImplementation(({ where }: any) =>
      Promise.resolve(where.id === baseOilChange.id && where.orgId === baseOilChange.orgId ? baseOilChange : null),
    ),
    delete: jest.fn().mockResolvedValue(baseOilChange),
  },
  fuelExpense: {
    create: jest.fn().mockResolvedValue({ id: 'exp-1', orgId: 'test-org', vehicleId: 'veh-1', amountCents: 50000 }),
    findFirst: jest.fn().mockImplementation(({ where }: any) =>
      Promise.resolve(where.id === 'exp-1' && where.orgId === 'test-org' ? { id: 'exp-1', orgId: 'test-org', vehicleId: 'veh-1' } : null),
    ),
    delete: jest.fn().mockResolvedValue({ id: 'exp-1' }),
  },
  tankMovement: {
    create: jest.fn().mockResolvedValue({ id: 'tank-1', orgId: 'test-org', product: 'diesel', direction: 'in', litres: 100 }),
    findFirst: jest.fn().mockImplementation(({ where }: any) =>
      Promise.resolve(where.id === 'tank-1' && where.orgId === 'test-org' ? { id: 'tank-1', orgId: 'test-org', product: 'diesel' } : null),
    ),
    delete: jest.fn().mockResolvedValue({ id: 'tank-1' }),
  },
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

  describe('CreateFuelRecordCommandHandler', () => {
    it('creates a fuel record and emits FUEL_RECORD_CREATED', async () => {
      const { bus } = mockEventBus();
      const handler = new CreateFuelRecordCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(CREATE_FUEL_RECORD, {
        vehicleId: 'veh-1', departureDate: '2026-12-20T08:00:00.000Z',
        kmStart: 1000, kmEnd: 1300, dieselLitres: 90, adBlueLitres: 4,
      }));
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.FUEL_RECORD_CREATED);
      expect(mockTx.fuelRecord.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ orgId: 'test-org', vehicleId: 'veh-1', kmStart: 1000, kmEnd: 1300 }),
      }));
    });

    it('rejects a return km lower than the start km', async () => {
      const { bus } = mockEventBus();
      const handler = new CreateFuelRecordCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(CREATE_FUEL_RECORD, {
        vehicleId: 'veh-1', departureDate: '2026-12-20T08:00:00.000Z',
        kmStart: 1300, kmEnd: 1000, dieselLitres: 90,
      }));
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/retour/i);
      expect(mockTx.fuelRecord.create).not.toHaveBeenCalled();
    });
  });

  describe('DeleteFuelRecordCommandHandler', () => {
    it('deletes a fuel record and emits FUEL_RECORD_DELETED', async () => {
      const { bus } = mockEventBus();
      const handler = new DeleteFuelRecordCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(DELETE_FUEL_RECORD, { id: 'fuel-1' }));
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.FUEL_RECORD_DELETED);
    });

    it('treats another org\'s fuel record as not found', async () => {
      const { bus } = mockEventBus();
      const handler = new DeleteFuelRecordCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(DELETE_FUEL_RECORD, { id: 'fuel-1' }, { orgId: 'other-org' }));
      expect(result.success).toBe(false);
      expect(mockTx.fuelRecord.delete).not.toHaveBeenCalled();
    });
  });

  describe('CreateOilChangeCommandHandler', () => {
    it('creates an oil change and emits OIL_CHANGE_CREATED', async () => {
      const { bus } = mockEventBus();
      const handler = new CreateOilChangeCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(CREATE_OIL_CHANGE, {
        vehicleId: 'veh-1', date: '2026-12-20T08:00:00.000Z', kmAtChange: 20000,
        elements: { oilFilter: true }, nextDueKm: 30000,
      }));
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.OIL_CHANGE_CREATED);
    });
  });

  describe('DeleteOilChangeCommandHandler', () => {
    it('deletes an oil change and emits OIL_CHANGE_DELETED', async () => {
      const { bus } = mockEventBus();
      const handler = new DeleteOilChangeCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(DELETE_OIL_CHANGE, { id: 'oil-1' }));
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.OIL_CHANGE_DELETED);
    });
  });

  describe('Fuel expense and tank commands', () => {
    it('creates a fuel expense and emits FUEL_EXPENSE_CREATED', async () => {
      const { bus } = mockEventBus();
      const handler = new CreateFuelExpenseCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(CREATE_FUEL_EXPENSE, {
        vehicleId: 'veh-1', date: '2026-12-20T08:00:00.000Z', amountCents: 50000,
      }));
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.FUEL_EXPENSE_CREATED);
    });

    it('deletes a fuel expense and emits FUEL_EXPENSE_DELETED', async () => {
      const { bus } = mockEventBus();
      const handler = new DeleteFuelExpenseCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(DELETE_FUEL_EXPENSE, { id: 'exp-1' }));
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.FUEL_EXPENSE_DELETED);
    });

    it('creates a tank movement and emits TANK_MOVEMENT_CREATED', async () => {
      const { bus } = mockEventBus();
      const handler = new CreateTankMovementCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(CREATE_TANK_MOVEMENT, {
        date: '2026-12-20T08:00:00.000Z', product: 'diesel', direction: 'in', litres: 100,
      }));
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.TANK_MOVEMENT_CREATED);
    });

    it('rejects an invalid tank product', async () => {
      const { bus } = mockEventBus();
      const handler = new CreateTankMovementCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(CREATE_TANK_MOVEMENT, {
        date: '2026-12-20T08:00:00.000Z', product: 'essence', direction: 'in', litres: 100,
      }));
      expect(result.success).toBe(false);
      expect(mockTx.tankMovement.create).not.toHaveBeenCalled();
    });

    it('deletes a tank movement and emits TANK_MOVEMENT_DELETED', async () => {
      const { bus } = mockEventBus();
      const handler = new DeleteTankMovementCommandHandler(mockPrisma, bus);
      const result = await handler.execute(createTestCommand(DELETE_TANK_MOVEMENT, { id: 'tank-1' }));
      expect(result.success).toBe(true);
      expect(result.events[0].type).toBe(EVENT_TYPES.TANK_MOVEMENT_DELETED);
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
