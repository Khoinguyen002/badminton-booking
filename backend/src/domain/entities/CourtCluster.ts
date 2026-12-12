import { assertSafeString } from '../../utils/validation.js';
import { ValidationError } from '../errors/DomainError.js';

/** Thuộc tính lưu trữ của một Điểm sân (cơ sở / địa điểm). */
export interface CourtClusterProps {
  id: number;
  name: string;
  address: string;
  description: string;
}

/**
 * Thực thể Điểm sân (`CourtCluster`): đại diện cho một cơ sở sân cầu lông gồm nhiều sân cầu lông trực thuộc.
 * Đóng gói (Encapsulation) kiểm tra độ dài và tính hợp lệ của tên, địa chỉ và mô tả tiện ích.
 */
export class CourtCluster {
  private readonly props: CourtClusterProps;

  /**
   * Khởi tạo và kiểm tra toàn bộ ràng buộc đầu vào cho Điểm sân.
   */
  public constructor(props: {
    id: number;
    name: string;
    address: string;
    description?: string;
  }) {
    const trimmedName = assertSafeString(props.name, 'Tên điểm sân').trim();
    if (!trimmedName || trimmedName.length > 120) {
      throw new ValidationError('Tên điểm sân phải từ 1 đến 120 ký tự.');
    }

    const trimmedAddress = assertSafeString(props.address, 'Địa chỉ điểm sân').trim();
    if (!trimmedAddress || trimmedAddress.length > 255) {
      throw new ValidationError('Địa chỉ điểm sân phải từ 1 đến 255 ký tự.');
    }

    const rawDesc =
      props.description !== undefined
        ? assertSafeString(props.description, 'Mô tả điểm sân').trim()
        : '';
    if (rawDesc.length > 500) {
      throw new ValidationError('Mô tả điểm sân tối đa 500 ký tự.');
    }

    this.props = {
      id: props.id,
      name: trimmedName,
      address: trimmedAddress,
      description: rawDesc,
    };
  }

  public get id(): number {
    return this.props.id;
  }

  public get name(): string {
    return this.props.name;
  }

  public get address(): string {
    return this.props.address;
  }

  public get description(): string {
    return this.props.description;
  }

  /** Trả về bản sao dữ liệu Điểm sân dùng cho phản hồi JSON. */
  public toJSON(): CourtClusterProps {
    return { ...this.props };
  }
}
