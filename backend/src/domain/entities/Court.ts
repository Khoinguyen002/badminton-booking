import { assertSafeString, parsePositiveInt } from '../../utils/validation.js';
import { ValidationError } from '../errors/DomainError.js';

/** Trạng thái vận hành của Sân cầu lông: Hoạt động hoặc Bảo trì. */
export type CourtStatus = 'ACTIVE' | 'MAINTENANCE';
/** Bản đồ ánh xạ giờ (6..21) sang đơn giá VNĐ (giá = 0 nghĩa là khóa khung giờ). */
export type SlotPricesMap = Record<number, number>;

/** Thuộc tính đầy đủ của một Sân cầu lông. */
export interface CourtProps {
  id: number;
  clusterId: number;
  clusterName: string;
  clusterAddress: string;
  clusterDescription: string;
  name: string;
  locationDetail: string;
  pricePerHour: number;
  slotPrices: SlotPricesMap;
  status: CourtStatus;
}

/** Dữ liệu đầu vào khi khởi tạo thực thể Court (cho phép tùy chọn một số trường suy diễn). */
export interface CourtCreateProps {
  id: number;
  clusterId: number;
  clusterName?: string;
  clusterAddress?: string;
  clusterDescription?: string;
  name: string;
  locationDetail?: string;
  pricePerHour?: number;
  slotPrices?: Record<string | number, unknown> | null;
  status: CourtStatus;
}

/**
 * Thực thể Sân cầu lông (`Court`):
 * - Đóng gói cấu hình 16 khung giờ (06h–21h), giá gốc tham chiếu và trạng thái sân.
 * - Đảm bảo tính tiền chính xác theo từng khung giờ (`calculateTotalForHours`) và kiểm tra khả dụng (`assertBookable`).
 */
export class Court {
  public static readonly OPEN_HOUR = 6;
  public static readonly LAST_SLOT_HOUR = 21;
  public static readonly SLOT_HOURS: readonly number[] = Array.from(
    { length: Court.LAST_SLOT_HOUR - Court.OPEN_HOUR + 1 },
    (_, idx) => idx + Court.OPEN_HOUR,
  );
  public static readonly MAX_PRICE_PER_HOUR = 100_000_000;

  private readonly props: CourtProps;

  /**
   * Khởi tạo và chuẩn hóa bảng giá 16 khung giờ, tên sân, vị trí và trạng thái hoạt động.
   */
  public constructor(props: CourtCreateProps) {
    const validClusterId = parsePositiveInt(props.clusterId, 'Mã điểm sân');

    const trimmedName = assertSafeString(props.name, 'Tên sân').trim();
    if (!trimmedName || trimmedName.length > 100) {
      throw new ValidationError('Tên sân phải từ 1 đến 100 ký tự.');
    }

    const rawLocation =
      props.locationDetail !== undefined
        ? assertSafeString(props.locationDetail, 'Vị trí sân cụ thể').trim()
        : '';
    if (rawLocation.length > 150) {
      throw new ValidationError('Vị trí sân cụ thể tối đa 150 ký tự.');
    }

    const fallbackPrice =
      typeof props.pricePerHour === 'number' &&
      Number.isInteger(props.pricePerHour) &&
      props.pricePerHour > 0 &&
      props.pricePerHour <= Court.MAX_PRICE_PER_HOUR
        ? props.pricePerHour
        : null;

    const normalizedSlotPrices: SlotPricesMap = {};
    const rawSlotPrices =
      props.slotPrices && typeof props.slotPrices === 'object'
        ? props.slotPrices
        : {};

    for (const hour of Court.SLOT_HOURS) {
      const candidate =
        rawSlotPrices[hour] !== undefined
          ? Number(rawSlotPrices[hour])
          : rawSlotPrices[String(hour)] !== undefined
            ? Number(rawSlotPrices[String(hour)])
            : fallbackPrice;

      if (
        typeof candidate !== 'number' ||
        !Number.isInteger(candidate) ||
        candidate < 0 ||
        candidate > Court.MAX_PRICE_PER_HOUR
      ) {
        throw new ValidationError(
          `Đơn giá khung giờ ${String(hour).padStart(2, '0')}h phải là số nguyên không âm (tối đa 100.000.000đ).`,
        );
      }

      normalizedSlotPrices[hour] = candidate;
    }

    const activeSlotPrices = Object.values(normalizedSlotPrices).filter((p) => p > 0);
    const minSlotPrice = activeSlotPrices.length > 0 ? Math.min(...activeSlotPrices) : 0;
    const resolvedBasePrice = fallbackPrice ?? (minSlotPrice > 0 ? minSlotPrice : 70000);

    if (props.status !== 'ACTIVE' && props.status !== 'MAINTENANCE') {
      throw new ValidationError(
        'Trạng thái sân chỉ nhận ACTIVE hoặc MAINTENANCE.',
      );
    }

    this.props = {
      id: props.id,
      clusterId: validClusterId,
      clusterName: (props.clusterName ?? '').trim(),
      clusterAddress: (props.clusterAddress ?? '').trim(),
      clusterDescription: (props.clusterDescription ?? '').trim(),
      name: trimmedName,
      locationDetail: rawLocation,
      pricePerHour: resolvedBasePrice,
      slotPrices: normalizedSlotPrices,
      status: props.status,
    };
  }

  public get id(): number {
    return this.props.id;
  }

  public get clusterId(): number {
    return this.props.clusterId;
  }

  public get clusterName(): string {
    return this.props.clusterName;
  }

  public get clusterAddress(): string {
    return this.props.clusterAddress;
  }

  public get clusterDescription(): string {
    return this.props.clusterDescription;
  }

  public get name(): string {
    return this.props.name;
  }

  public get locationDetail(): string {
    return this.props.locationDetail;
  }

  public get pricePerHour(): number {
    return this.props.pricePerHour;
  }

  public get slotPrices(): Readonly<SlotPricesMap> {
    return this.props.slotPrices;
  }

  public get status(): CourtStatus {
    return this.props.status;
  }

  /** Kiểm tra sân có đang ở trạng thái hoạt động (`ACTIVE`) để nhận đặt lịch hay không. */
  public isBookable(): boolean {
    return this.props.status === 'ACTIVE';
  }

  /** Khẳng định sân có thể đặt; ném `ValidationError` nếu sân đang bảo trì. */
  public assertBookable(): void {
    if (!this.isBookable()) {
      throw new ValidationError(`Sân "${this.props.name}" hiện đang bảo trì.`);
    }
  }

  /**
   * Lấy đơn giá của khung giờ `hour`; ném lỗi nếu khung giờ bị khóa (`price <= 0`).
   */
  public getPriceForHour(hour: number): number {
    const price = this.props.slotPrices[hour];
    if (typeof price !== 'number' || price <= 0) {
      throw new ValidationError(
        `Khung giờ ${String(hour).padStart(2, '0')}h hiện không khả dụng để đặt lịch.`,
      );
    }
    return price;
  }

  /**
   * Tính tổng tiền dựa trên danh sách từng khung giờ cụ thể đã chọn.
   */
  public calculateTotalForHours(slotHours: readonly number[]): number {
    if (!Array.isArray(slotHours) || slotHours.length === 0) {
      throw new ValidationError('Số lượng khung giờ đặt phải lớn hơn 0.');
    }
    let total = 0;
    for (const hour of slotHours) {
      total += this.getPriceForHour(hour);
    }
    return total;
  }

  /**
   * @deprecated Sử dụng `calculateTotalForHours` để tính theo bảng giá từng khung giờ.
   */
  public calculateTotal(slotCount: number): number {
    if (!Number.isInteger(slotCount) || slotCount <= 0) {
      throw new ValidationError('Số lượng khung giờ đặt phải lớn hơn 0.');
    }
    return this.props.pricePerHour * slotCount;
  }

  /** Xuất đối tượng DTO (kèm bản sao `slotPrices` để bảo vệ tính đóng gói). */
  public toJSON(): CourtProps {
    return {
      ...this.props,
      slotPrices: { ...this.props.slotPrices },
    };
  }
}
