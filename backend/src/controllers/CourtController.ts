import { Context } from 'hono';
import { CourtService } from '../services/CourtService.js';

export class CourtController {
  private readonly courtService: CourtService;

  public constructor(courtService: CourtService) {
    this.courtService = courtService;
  }

  public listCourts = async (c: Context) => {
    const courts = await this.courtService.listCourts();
    return c.json({
      data: courts.map((court) => court.toJSON()),
    });
  };
}
