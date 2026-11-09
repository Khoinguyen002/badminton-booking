import { assertSafeString } from '../../utils/validation.js';
import { ValidationError } from '../errors/DomainError.js';

export interface CourtClusterProps {
  id: number;
  name: string;
  address: string;
  description: string;
}

export class CourtCluster {
  private readonly props: CourtClusterProps;

  public constructor(props: {
    id: number;
    name: string;
    address: string;
    description?: string;
  }) {
    const trimmedName = assertSafeString(props.name, 'Tên điểm sân / cụm sân').trim();
    if (!trimmedName || trimmedName.length > 120) {
      throw new ValidationError('Tên điểm sân phải từ 1 đến 120 ký tự.');
    }

    const trimmedAddress = assertSafeString(props.address, 'Địa chỉ điểm sân').trim();
    if (!trimmedAddress || trimmedAddress.length > 255) {
      throw new ValidationError('Địa chỉ điểm sân phải từ 1 đến 255 ký tự.');
    }

    const rawDesc =
      typeof props.description === 'string' ? props.description.trim() : '';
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

  public toJSON(): CourtClusterProps {
    return { ...this.props };
  }
}
