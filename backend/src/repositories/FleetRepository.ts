import { PrismaClient, Trailer, Vehicle, Driver, VehicleDocument, FuelRecord, FuelExpense, TankMovement, OilChange } from '@prisma/client';

export interface CreateTrailerDTO {
  orgId: string;
  plate: string;
  type?: string;
  carrierId?: string | null;
  capacityKg?: number | null;
}

export interface UpdateTrailerDTO {
  plate?: string;
  type?: string;
  carrierId?: string | null;
  capacityKg?: number | null;
}

export interface CreateVehicleDocumentDTO {
  orgId: string;
  type: string;
  expiresAt: Date;
  vehicleId?: string | null;
  trailerId?: string | null;
  fileUrl?: string | null;
  notes?: string | null;
}

export interface CreateFuelRecordDTO {
  orgId: string;
  vehicleId: string;
  driverId?: string | null;
  shipmentId?: string | null;
  departureDate: Date;
  kmStart: number;
  kmEnd: number;
  dieselLitres: number;
  adBlueLitres?: number;
  notes?: string | null;
}

export interface CreateOilChangeDTO {
  orgId: string;
  vehicleId: string;
  date: Date;
  kmAtChange: number;
  oilKm?: number | null;
  elements?: Record<string, boolean> | null;
  nextDueKm?: number | null;
  nextDueDate?: Date | null;
  note?: string | null;
}

export interface CreateFuelExpenseDTO {
  orgId: string;
  vehicleId: string;
  date: Date;
  amountCents: number;
  currency?: string;
  notes?: string | null;
}

export interface CreateTankMovementDTO {
  orgId: string;
  date: Date;
  vehicleId?: string | null;
  product: string;
  direction: string;
  litres: number;
  notes?: string | null;
}

export interface IFleetRepository {
  vehicles(orgId: string): Promise<Vehicle[]>;
  drivers(orgId: string): Promise<Driver[]>;
  trailers(orgId: string): Promise<Trailer[]>;
  trailerById(id: string, orgId: string): Promise<Trailer | null>;
  createTrailer(data: CreateTrailerDTO): Promise<Trailer>;
  updateTrailer(id: string, orgId: string, data: UpdateTrailerDTO): Promise<Trailer | null>;
  archiveTrailer(id: string, orgId: string): Promise<Trailer | null>;
  documents(orgId: string): Promise<VehicleDocument[]>;
  documentById(id: string, orgId: string): Promise<VehicleDocument | null>;
  createDocument(data: CreateVehicleDocumentDTO): Promise<VehicleDocument>;
  deleteDocument(id: string, orgId: string): Promise<boolean>;
  fuelRecords(orgId: string): Promise<FuelRecord[]>;
  fuelRecordById(id: string, orgId: string): Promise<FuelRecord | null>;
  createFuelRecord(data: CreateFuelRecordDTO): Promise<FuelRecord>;
  deleteFuelRecord(id: string, orgId: string): Promise<boolean>;
  oilChanges(orgId: string): Promise<OilChange[]>;
  oilChangeById(id: string, orgId: string): Promise<OilChange | null>;
  createOilChange(data: CreateOilChangeDTO): Promise<OilChange>;
  deleteOilChange(id: string, orgId: string): Promise<boolean>;
  fuelExpenses(orgId: string): Promise<FuelExpense[]>;
  fuelExpenseById(id: string, orgId: string): Promise<FuelExpense | null>;
  createFuelExpense(data: CreateFuelExpenseDTO): Promise<FuelExpense>;
  deleteFuelExpense(id: string, orgId: string): Promise<boolean>;
  tankMovements(orgId: string): Promise<TankMovement[]>;
  tankMovementById(id: string, orgId: string): Promise<TankMovement | null>;
  createTankMovement(data: CreateTankMovementDTO): Promise<TankMovement>;
  deleteTankMovement(id: string, orgId: string): Promise<boolean>;
}

export class FleetRepository implements IFleetRepository {
  constructor(private prisma: PrismaClient) {}

  async vehicles(orgId: string): Promise<Vehicle[]> {
    return this.prisma.vehicle.findMany({ where: { orgId }, orderBy: { plate: 'asc' } });
  }

  async drivers(orgId: string): Promise<Driver[]> {
    return this.prisma.driver.findMany({ where: { orgId }, orderBy: { name: 'asc' } });
  }

  async trailers(orgId: string): Promise<Trailer[]> {
    return this.prisma.trailer.findMany({ where: { orgId }, orderBy: { plate: 'asc' } });
  }

  async trailerById(id: string, orgId: string): Promise<Trailer | null> {
    return this.prisma.trailer.findFirst({ where: { id, orgId } });
  }

  async createTrailer(data: CreateTrailerDTO): Promise<Trailer> {
    return this.prisma.trailer.create({
      data: {
        orgId: data.orgId,
        plate: data.plate,
        type: data.type ?? 'semi',
        carrierId: data.carrierId ?? null,
        capacityKg: data.capacityKg ?? null,
      },
    });
  }

  async updateTrailer(id: string, orgId: string, data: UpdateTrailerDTO): Promise<Trailer | null> {
    if (!(await this.trailerById(id, orgId))) return null;
    return this.prisma.trailer.update({
      where: { id, orgId },
      data: {
        plate: data.plate,
        type: data.type,
        carrierId: data.carrierId,
        capacityKg: data.capacityKg,
      },
    });
  }

  async archiveTrailer(id: string, orgId: string): Promise<Trailer | null> {
    if (!(await this.trailerById(id, orgId))) return null;
    return this.prisma.trailer.update({ where: { id, orgId }, data: { archived: true } });
  }

  async documents(orgId: string): Promise<VehicleDocument[]> {
    return this.prisma.vehicleDocument.findMany({
      where: { orgId },
      orderBy: { expiresAt: 'asc' },
    });
  }

  async documentById(id: string, orgId: string): Promise<VehicleDocument | null> {
    return this.prisma.vehicleDocument.findFirst({ where: { id, orgId } });
  }

  async createDocument(data: CreateVehicleDocumentDTO): Promise<VehicleDocument> {
    return this.prisma.vehicleDocument.create({
      data: {
        orgId: data.orgId,
        type: data.type,
        expiresAt: data.expiresAt,
        vehicleId: data.vehicleId ?? null,
        trailerId: data.trailerId ?? null,
        fileUrl: data.fileUrl ?? null,
        notes: data.notes ?? null,
      },
    });
  }

  async deleteDocument(id: string, orgId: string): Promise<boolean> {
    if (!(await this.documentById(id, orgId))) return false;
    await this.prisma.vehicleDocument.delete({ where: { id, orgId } });
    return true;
  }

  async fuelRecords(orgId: string): Promise<FuelRecord[]> {
    return this.prisma.fuelRecord.findMany({ where: { orgId }, orderBy: { departureDate: 'desc' } });
  }

  async fuelRecordById(id: string, orgId: string): Promise<FuelRecord | null> {
    return this.prisma.fuelRecord.findFirst({ where: { id, orgId } });
  }

  async createFuelRecord(data: CreateFuelRecordDTO): Promise<FuelRecord> {
    return this.prisma.fuelRecord.create({
      data: {
        orgId: data.orgId,
        vehicleId: data.vehicleId,
        driverId: data.driverId ?? null,
        shipmentId: data.shipmentId ?? null,
        departureDate: data.departureDate,
        kmStart: data.kmStart,
        kmEnd: data.kmEnd,
        dieselLitres: data.dieselLitres,
        adBlueLitres: data.adBlueLitres ?? 0,
        notes: data.notes ?? null,
      },
    });
  }

  async deleteFuelRecord(id: string, orgId: string): Promise<boolean> {
    if (!(await this.fuelRecordById(id, orgId))) return false;
    await this.prisma.fuelRecord.delete({ where: { id, orgId } });
    return true;
  }

  async oilChanges(orgId: string): Promise<OilChange[]> {
    return this.prisma.oilChange.findMany({ where: { orgId }, orderBy: { date: 'desc' } });
  }

  async oilChangeById(id: string, orgId: string): Promise<OilChange | null> {
    return this.prisma.oilChange.findFirst({ where: { id, orgId } });
  }

  async createOilChange(data: CreateOilChangeDTO): Promise<OilChange> {
    return this.prisma.oilChange.create({
      data: {
        orgId: data.orgId,
        vehicleId: data.vehicleId,
        date: data.date,
        kmAtChange: data.kmAtChange,
        oilKm: data.oilKm ?? null,
        elements: data.elements ?? undefined,
        nextDueKm: data.nextDueKm ?? null,
        nextDueDate: data.nextDueDate ?? null,
        note: data.note ?? null,
      },
    });
  }

  async deleteOilChange(id: string, orgId: string): Promise<boolean> {
    if (!(await this.oilChangeById(id, orgId))) return false;
    await this.prisma.oilChange.delete({ where: { id, orgId } });
    return true;
  }

  async fuelExpenses(orgId: string): Promise<FuelExpense[]> {
    return this.prisma.fuelExpense.findMany({ where: { orgId }, orderBy: { date: 'desc' } });
  }

  async fuelExpenseById(id: string, orgId: string): Promise<FuelExpense | null> {
    return this.prisma.fuelExpense.findFirst({ where: { id, orgId } });
  }

  async createFuelExpense(data: CreateFuelExpenseDTO): Promise<FuelExpense> {
    return this.prisma.fuelExpense.create({
      data: {
        orgId: data.orgId,
        vehicleId: data.vehicleId,
        date: data.date,
        amountCents: data.amountCents,
        currency: data.currency,
        notes: data.notes ?? null,
      },
    });
  }

  async deleteFuelExpense(id: string, orgId: string): Promise<boolean> {
    if (!(await this.fuelExpenseById(id, orgId))) return false;
    await this.prisma.fuelExpense.delete({ where: { id, orgId } });
    return true;
  }

  async tankMovements(orgId: string): Promise<TankMovement[]> {
    return this.prisma.tankMovement.findMany({ where: { orgId }, orderBy: { date: 'desc' } });
  }

  async tankMovementById(id: string, orgId: string): Promise<TankMovement | null> {
    return this.prisma.tankMovement.findFirst({ where: { id, orgId } });
  }

  async createTankMovement(data: CreateTankMovementDTO): Promise<TankMovement> {
    return this.prisma.tankMovement.create({
      data: {
        orgId: data.orgId,
        vehicleId: data.vehicleId ?? null,
        date: data.date,
        product: data.product,
        direction: data.direction,
        litres: data.litres,
        notes: data.notes ?? null,
      },
    });
  }

  async deleteTankMovement(id: string, orgId: string): Promise<boolean> {
    if (!(await this.tankMovementById(id, orgId))) return false;
    await this.prisma.tankMovement.delete({ where: { id, orgId } });
    return true;
  }
}
