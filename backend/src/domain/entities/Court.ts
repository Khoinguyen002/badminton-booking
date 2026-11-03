import { ValidationError } from '../errors/DomainError.js';

export type CourtStatus = 'ACTIVE' | 'MAINTENANCE';

export interface CourtProps {
  id: number;
  name: string;
  pricePerHour: number;
  status: CourtStatus;
}

export class Court {
  private readonly props: CourtProps;

  public constructor(props: CourtProps) {
    const trimmedName = props.name.trim();
    if (!trimmedName) {
      throw new ValidationError('Tên sân không được để trống.');
    }
    if (!Number.isInteger(props.pricePerHour) || props.pricePerHour <= 0) {
      throw new ValidationError('Đơn giá thuê theo giờ phải là số nguyên dương.');
    }

    this.props = {
      ...props,
      name: trimmedName,
    };
  }

  public get id(): number {
    return this.props.id;
  }

  public get name(): string {
    return this.props.name;
  }

  public get pricePerHour(): number {
    return this.props.pricePerHour;
  }

  public get status(): CourtStatus {
    return this.props.status;
  }

  public isBookable(): boolean {
    return this.props.status === 'ACTIVE';
  }

  public assertBookable(): void {
    if (!this.isBookable()) {
      throw new ValidationError(`Sân "${this.props.name}" hiện đang bảo trì.`);
    }
  }

  public calculateTotal(slotCount: number): number {
    if (!Number.isInteger(slotCount) || slotCount <= 0) {
      throw new ValidationError('Số lượng khung giờ đặt phải lớn hơn 0.');
    }
    return this.props.pricePerHour * slotCount;
  }

  public toJSON(): CourtProps {
    return { ...this.props };
  }
}
