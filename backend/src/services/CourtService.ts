import { Court } from '../domain/entities/Court.js';
import { NotFoundError } from '../domain/errors/DomainError.js';
import { CourtRepository } from '../repositories/CourtRepository.js';

export class CourtService {
  private readonly courtRepository: CourtRepository;

  public constructor(courtRepository: CourtRepository) {
    this.courtRepository = courtRepository;
  }

  public async listCourts(): Promise<Court[]> {
    return this.courtRepository.findAll();
  }

  public async getCourtOrThrow(id: number): Promise<Court> {
    const court = await this.courtRepository.findById(id);
    if (!court) {
      throw new NotFoundError(`Không tìm thấy sân với mã #${id}.`);
    }
    return court;
  }
}
