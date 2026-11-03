import { Court, CourtProps, CourtStatus } from '../domain/entities/Court.js';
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
    input: { name: unknown; pricePerHour: unknown; status?: unknown },
  ): Promise<Court> {
    actor.assertCanManageCourts();
    const draft = new Court({
      id: 0,
      name: input.name as string,
      pricePerHour: input.pricePerHour as number,
      status: (input.status ?? 'ACTIVE') as CourtStatus,
    });
    return this.courtRepository.create(draft);
  }

  public async updateCourt(
    actor: User,
    id: number,
    input: { name: unknown; pricePerHour: unknown; status: unknown },
  ): Promise<Court> {
    actor.assertCanManageCourts();
    const draft = new Court({
      id,
      name: input.name as string,
      pricePerHour: input.pricePerHour as number,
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
