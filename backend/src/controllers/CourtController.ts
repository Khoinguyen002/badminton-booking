import { Context } from 'hono';
import { CourtService } from '../services/CourtService.js';
import { AppEnv } from '../types/hono.js';
import { parseJsonBody, parsePositiveInt } from '../utils/validation.js';

export class CourtController {
  private readonly courtService: CourtService;

  public constructor(courtService: CourtService) {
    this.courtService = courtService;
  }

  public listClusters = async (c: Context) => {
    const clusters = await this.courtService.listClusters();
    return c.json({
      data: clusters.map((cluster) => cluster.toJSON()),
    });
  };

  public createCluster = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const body = await parseJsonBody<{
      name?: unknown;
      address?: unknown;
      description?: unknown;
    }>(c);
    const cluster = await this.courtService.createCluster(actor, {
      name: body.name,
      address: body.address,
      description: body.description,
    });
    return c.json({ data: cluster.toJSON() }, 201);
  };

  public updateCluster = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const id = parsePositiveInt(c.req.param('id'), 'Mã điểm sân');
    const body = await parseJsonBody<{
      name?: unknown;
      address?: unknown;
      description?: unknown;
    }>(c);
    const cluster = await this.courtService.updateCluster(actor, id, {
      name: body.name,
      address: body.address,
      description: body.description,
    });
    return c.json({ data: cluster.toJSON() });
  };

  public deleteCluster = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const id = Number(c.req.param('id'));
    await this.courtService.deleteCluster(actor, id);
    return c.json({ data: { message: 'Xóa điểm sân thành công.' } });
  };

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
      clusterId?: unknown;
      name?: unknown;
      locationDetail?: unknown;
      pricePerHour?: unknown;
      slotPrices?: unknown;
      status?: unknown;
    }>(c);
    const court = await this.courtService.createCourt(actor, {
      clusterId: body.clusterId,
      name: body.name,
      locationDetail: body.locationDetail,
      pricePerHour: body.pricePerHour,
      slotPrices: body.slotPrices,
      status: body.status,
    });
    return c.json({ data: court.toJSON() }, 201);
  };

  public updateCourt = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const id = parsePositiveInt(c.req.param('id'), 'Mã sân');
    const body = await parseJsonBody<{
      clusterId?: unknown;
      name?: unknown;
      locationDetail?: unknown;
      pricePerHour?: unknown;
      slotPrices?: unknown;
      status?: unknown;
    }>(c);
    const court = await this.courtService.updateCourt(actor, id, {
      clusterId: body.clusterId,
      name: body.name,
      locationDetail: body.locationDetail,
      pricePerHour: body.pricePerHour,
      slotPrices: body.slotPrices,
      status: body.status,
    });
    return c.json({ data: court.toJSON() });
  };
}
