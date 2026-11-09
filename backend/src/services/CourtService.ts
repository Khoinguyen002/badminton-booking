import { Court, CourtProps, CourtStatus } from '../domain/entities/Court.js';
import { CourtCluster } from '../domain/entities/CourtCluster.js';
import { User } from '../domain/entities/User.js';
import { NotFoundError } from '../domain/errors/DomainError.js';
import { CourtRepository } from '../repositories/CourtRepository.js';
import { assertValidCalendarDate } from '../utils/validation.js';

export interface CourtAvailabilityDto extends CourtProps {
  bookedHours: number[];
}

export class CourtService {
  private readonly courtRepository: CourtRepository;

  public constructor(courtRepository: CourtRepository) {
    this.courtRepository = courtRepository;
  }

  public async listClusters(): Promise<CourtCluster[]> {
    return this.courtRepository.findAllClusters();
  }

  public async createCluster(
    actor: User,
    input: { name: unknown; address: unknown; description?: unknown },
  ): Promise<CourtCluster> {
    actor.assertCanManageCourts();
    const draft = new CourtCluster({
      id: 0,
      name: input.name as string,
      address: input.address as string,
      description: input.description as string | undefined,
    });
    return this.courtRepository.createCluster(draft);
  }

  public async updateCluster(
    actor: User,
    id: number,
    input: { name: unknown; address: unknown; description?: unknown },
  ): Promise<CourtCluster> {
    actor.assertCanManageCourts();
    const draft = new CourtCluster({
      id,
      name: input.name as string,
      address: input.address as string,
      description: input.description as string | undefined,
    });
    return this.courtRepository.updateCluster(draft);
  }

  public async deleteCluster(actor: User, id: number): Promise<void> {
    actor.assertCanManageCourts();
    await this.courtRepository.deleteCluster(id);
  }

  public async listCourts(): Promise<Court[]> {
    return this.courtRepository.findAll();
  }

  public async getAvailability(rawDate: unknown): Promise<CourtAvailabilityDto[]> {
    const date = assertValidCalendarDate(rawDate, 'Ngày tra cứu lịch sân');
    const [courts, bookedMap] = await Promise.all([
      this.courtRepository.findAll(),
      this.courtRepository.findBookedHoursByDate(date),
    ]);

    return courts.map((court) => ({
      ...court.toJSON(),
      bookedHours: bookedMap.get(court.id) ?? [],
    }));
  }

  public async createCourt(
    actor: User,
    input: {
      clusterId: unknown;
      name: unknown;
      locationDetail?: unknown;
      pricePerHour?: unknown;
      slotPrices?: unknown;
      status?: unknown;
    },
  ): Promise<Court> {
    actor.assertCanManageCourts();
    const draft = new Court({
      id: 0,
      clusterId: Number(input.clusterId),
      name: input.name as string,
      locationDetail: input.locationDetail as string | undefined,
      pricePerHour:
        input.pricePerHour !== undefined ? Number(input.pricePerHour) : undefined,
      slotPrices: (input.slotPrices ?? null) as Record<string, unknown> | null,
      status: (input.status ?? 'ACTIVE') as CourtStatus,
    });
    return this.courtRepository.create(draft);
  }

  public async updateCourt(
    actor: User,
    id: number,
    input: {
      clusterId: unknown;
      name: unknown;
      locationDetail?: unknown;
      pricePerHour?: unknown;
      slotPrices?: unknown;
      status: unknown;
    },
  ): Promise<Court> {
    actor.assertCanManageCourts();
    const draft = new Court({
      id,
      clusterId: Number(input.clusterId),
      name: input.name as string,
      locationDetail: input.locationDetail as string | undefined,
      pricePerHour:
        input.pricePerHour !== undefined ? Number(input.pricePerHour) : undefined,
      slotPrices: (input.slotPrices ?? null) as Record<string, unknown> | null,
      status: input.status as CourtStatus,
    });
    return this.courtRepository.update(draft);
  }

  public async getCourtOrThrow(id: number): Promise<Court> {
    const court = await this.courtRepository.findById(id);
    if (!court) {
      throw new NotFoundError(`Không tìm thấy sân với mã #${id}.`);
    }
    return court;
  }
}
