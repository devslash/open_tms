import { PrismaClient, Trailer, Vehicle, Driver, VehicleDocument } from '@prisma/client';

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
}
