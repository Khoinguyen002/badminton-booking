import { Court, CourtProps, CourtStatus } from '../domain/entities/Court.js';
import { CourtCluster } from '../domain/entities/CourtCluster.js';
import { User } from '../domain/entities/User.js';
import { NotFoundError } from '../domain/errors/DomainError.js';
import { CourtRepository } from '../repositories/CourtRepository.js';
import { assertValidCalendarDate, parsePositiveInt } from '../utils/validation.js';

/** DTO lịch sân theo ngày: gồm thông tin Sân và danh sách các giờ đã có người đặt. */
export interface CourtAvailabilityDto extends CourtProps {
  bookedHours: number[];
}

/**
 * Service điều phối nghiệp vụ quản lý Điểm sân (`CourtCluster`), Sân cầu lông (`Court`)
 * và tra cứu tình trạng sân trống theo ngày.
 */
export class CourtService {
  private readonly courtRepository: CourtRepository;

  /**
   * Khởi tạo CourtService với CourtRepository.
   */
  public constructor(courtRepository: CourtRepository) {
    this.courtRepository = courtRepository;
  }

  /** Lấy danh sách toàn bộ Điểm sân. */
  public async listClusters(): Promise<CourtCluster[]> {
    return this.courtRepository.findAllClusters();
  }

  /** Tạo mới Điểm sân sau khi xác thực đa hình quyền quản lý qua `actor.assertCanManageCourts()`. */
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

  /** Cập nhật thông tin Điểm sân hiện có (chỉ ADMIN). */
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

  /** Xóa Điểm sân theo mã ID (chỉ ADMIN). */
  public async deleteCluster(actor: User, id: number): Promise<void> {
    actor.assertCanManageCourts();
    await this.courtRepository.deleteCluster(id);
  }

  /** Lấy danh sách toàn bộ Sân cầu lông kèm thông tin Điểm sân. */
  public async listCourts(): Promise<Court[]> {
    return this.courtRepository.findAll();
  }

  /**
   * Tra cứu song song danh sách sân và các khung giờ đã đặt của ngày `rawDate` (`YYYY-MM-DD`).
   */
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

  /** Tạo Sân mới thuộc một Điểm sân hợp lệ (chỉ ADMIN). */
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
      clusterId: parsePositiveInt(input.clusterId, 'Mã điểm sân'),
      name: input.name as string,
      locationDetail: input.locationDetail as string | undefined,
      pricePerHour:
        input.pricePerHour !== undefined ? Number(input.pricePerHour) : undefined,
      slotPrices: (input.slotPrices ?? null) as Record<string, unknown> | null,
      status: (input.status ?? 'ACTIVE') as CourtStatus,
    });
    return this.courtRepository.create(draft);
  }

  /** Cập nhật thông tin sân, bảng giá 16 khung giờ và trạng thái hoạt động/bảo trì (chỉ ADMIN). */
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
      clusterId: parsePositiveInt(input.clusterId, 'Mã điểm sân'),
      name: input.name as string,
      locationDetail: input.locationDetail as string | undefined,
      pricePerHour:
        input.pricePerHour !== undefined ? Number(input.pricePerHour) : undefined,
      slotPrices: (input.slotPrices ?? null) as Record<string, unknown> | null,
      status: input.status as CourtStatus,
    });
    return this.courtRepository.update(draft);
  }

  /** Tìm một Sân theo mã ID; ném `NotFoundError` nếu không tồn tại. */
  public async getCourtOrThrow(id: number): Promise<Court> {
    const court = await this.courtRepository.findById(id);
    if (!court) {
      throw new NotFoundError(`Không tìm thấy sân với mã #${id}.`);
    }
    return court;
  }
}
