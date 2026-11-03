export interface CourtDto {
  id: number;
  name: string;
  pricePerHour: number;
  status: 'ACTIVE' | 'MAINTENANCE';
}

export async function fetchHealth(): Promise<{ status: string; timestamp: string }> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Không kết nối được Backend API.');
  }
  return res.json();
}

export async function fetchCourts(): Promise<CourtDto[]> {
  const res = await fetch('/api/courts');
  if (!res.ok) {
    throw new Error('Không tải được danh sách sân.');
  }
  const body = (await res.json()) as { data: CourtDto[] };
  return body.data;
}
