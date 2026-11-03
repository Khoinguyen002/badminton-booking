import { Context } from 'hono';
import { CourtService } from '../services/CourtService.js';
import { AppEnv } from '../types/hono.js';
import { parseJsonBody, parsePositiveInt } from '../utils/validation.js';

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

  public getAvailability = async (c: Context) => {
    const date = c.req.query('date');
    const availability = await this.courtService.getAvailability(date);
    return c.json({ data: availability });
  };

  public createCourt = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const body = await parseJsonBody<{
      name?: unknown;
      pricePerHour?: unknown;
      status?: unknown;
    }>(c);
    const court = await this.courtService.createCourt(actor, {
      name: body.name,
      pricePerHour: body.pricePerHour,
      status: body.status,
    });
    return c.json({ data: court.toJSON() }, 201);
  };

  public updateCourt = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const id = parsePositiveInt(c.req.param('id'), 'Mã sân');
    const body = await parseJsonBody<{
      name?: unknown;
      pricePerHour?: unknown;
      status?: unknown;
    }>(c);
    const court = await this.courtService.updateCourt(actor, id, {
      name: body.name,
      pricePerHour: body.pricePerHour,
      status: body.status,
    });
    return c.json({ data: court.toJSON() });
  };
}
