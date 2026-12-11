import { Context } from 'hono';
import { CourtService } from '../services/CourtService.js';
import { AppEnv } from '../types/hono.js';
import { parseJsonBody, parsePositiveInt } from '../utils/validation.js';

/**
 * Controller xử lý các HTTP request liên quan đến Điểm sân (CourtCluster) và Sân cầu lông (Court).
 * Chỉ nhận dữ liệu HTTP, gọi CourtService xử lý nghiệp vụ và trả JSON chuẩn hóa.
 */
export class CourtController {
  private readonly courtService: CourtService;

  /**
   * Khởi tạo CourtController với CourtService được inject tường minh.
   */
  public constructor(courtService: CourtService) {
    this.courtService = courtService;
  }

  /**
   * GET /api/courts/clusters — Lấy danh sách toàn bộ Điểm sân (công khai).
   */
  public listClusters = async (c: Context) => {
    const clusters = await this.courtService.listClusters();
    return c.json({
      data: clusters.map((cluster) => cluster.toJSON()),
    });
  };

  /**
   * POST /api/courts/clusters — Tạo Điểm sân mới (chỉ Quản lý sân / ADMIN).
   */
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

  /**
   * PUT /api/courts/clusters/:id — Cập nhật thông tin Điểm sân (chỉ Quản lý sân / ADMIN).
   */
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

  /**
   * DELETE /api/courts/clusters/:id — Xóa Điểm sân chưa có sân trực thuộc (chỉ Quản lý sân / ADMIN).
   */
  public deleteCluster = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const id = parsePositiveInt(c.req.param('id'), 'Mã điểm sân');
    await this.courtService.deleteCluster(actor, id);
    return c.json({ data: { message: 'Xóa điểm sân thành công.' } });
  };

  /**
   * GET /api/courts — Lấy danh sách toàn bộ Sân kèm thông tin Điểm sân và bảng giá 16 khung giờ.
   */
  public listCourts = async (c: Context) => {
    const courts = await this.courtService.listCourts();
    return c.json({
      data: courts.map((court) => court.toJSON()),
    });
  };

  /**
   * GET /api/courts/availability?date=YYYY-MM-DD — Tra cứu lịch sân trống/đã đặt theo ngày.
   */
  public getAvailability = async (c: Context) => {
    const date = c.req.query('date');
    const availability = await this.courtService.getAvailability(date);
    return c.json({ data: availability });
  };

  /**
   * POST /api/courts — Thêm Sân cầu lông mới vào Điểm sân (chỉ Quản lý sân / ADMIN).
   */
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

  /**
   * PUT /api/courts/:id — Cập nhật thông tin sân, bảng giá theo giờ và trạng thái hoạt động/bảo trì.
   */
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
