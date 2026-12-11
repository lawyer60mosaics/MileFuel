export const documents = [
  ['invoice', '购车发票', '图片或 PDF'],
  ['license', '行驶证', '图片或 PDF'],
  ['front', '车头照片', '拍下完整车头和车牌'],
  ['rear', '车尾照片', '拍下完整车尾和车牌'],
] as const;

export const feeTypes = { toll: '过路费', etc: 'ETC', parking: '停车费' } as const;
export type DocumentKey = (typeof documents)[number][0];
export type FeeType = keyof typeof feeTypes;
export type Mode = 'real' | 'demo';

export type Attachment = { id: string; name: string; mime: string };
export type Vehicle = {
  id: string;
  plate: string;
  model: string;
  owner: string;
  employee: string;
  files: Partial<Record<DocumentKey, Attachment>>;
};
export type Coordinates = { latitude: number; longitude: number; accuracy: number | null; at: string };
export type Checkpoint = {
  at: string;
  place: string;
  coordinates?: Coordinates;
  source: 'gps' | 'manual' | 'missing' | 'demo';
  photo?: Attachment;
  reading: number | null;
  amendedAt?: string;
  note: string;
};
export type Expense = {
  id: string;
  type: FeeType;
  cents: number | null;
  day: string;
  reference: string;
  note: string;
  files: Attachment[];
  pending: boolean;
};
export type Trip = {
  id: string;
  vehicleId: string;
  purpose: string;
  ding: string;
  start: Checkpoint;
  end?: Checkpoint;
  expenses: Expense[];
  noExpense: boolean;
};
export type Dataset = { vehicles: Vehicle[]; trips: Trip[] };
export type AppData = { mode: Mode; real: Dataset; demo: Dataset };

export function id(prefix: string) {
  const suffix = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${suffix}`;
}

export function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((number, index) => (index === 0 ? String(number) : String(number).padStart(2, '0')))
    .join('-');
}

export function periodNow(date = new Date()) {
  return {
    from: localDay(new Date(date.getFullYear(), date.getMonth(), 1)),
    to: localDay(new Date(date.getFullYear(), date.getMonth() + 1, 0)),
  };
}

export function clock(at: string) {
  const date = new Date(at);
  return [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':');
}

export function displayDate(at = new Date()) {
  const days = '日一二三四五六';
  return `${at.getMonth() + 1}月${at.getDate()}日 · 星期${days[at.getDay()]}`;
}

export function validDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00');
  return Number.isFinite(date.getTime()) && localDay(date) === value;
}

export function inPeriod(trips: Trip[], from: string, to: string, vehicleId = '') {
  if (!validDay(from) || !validDay(to) || from > to) return [];
  return trips.filter((trip) => {
    const day = localDay(new Date(trip.start.at));
    return day >= from && day <= to && (!vehicleId || trip.vehicleId === vehicleId);
  });
}

export function odometerValue(value: string) {
  const normalized = value.trim().replace(/[,，]/g, '');
  if (!normalized) return null;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(normalized)) return NaN;
  return Number(normalized);
}

export function expenseCents(value: string) {
  const normalized = value.trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

export function distance(trip: Trip) {
  const from = trip.start.reading;
  const to = trip.end?.reading;
  return from != null && to != null && to >= from ? Math.round((to - from) * 100) / 100 : null;
}

export function vehicleProgress(vehicle: Vehicle) {
  return documents.filter(([key]) => vehicle.files[key]).length;
}

export function locationStatus(point: Checkpoint) {
  if (point.source === 'demo') return '演示定位';
  if (point.source === 'manual') return '手填地点';
  if (point.source === 'missing') return '定位缺失';
  if (point.coordinates?.accuracy == null || point.coordinates.accuracy > 200) return '定位待核';
  return '设备定位';
}

export function tripIssues(trip: Trip, vehicle?: Vehicle) {
  const issues: string[] = [];
  if (!vehicle || vehicleProgress(vehicle) < 4) issues.push('车辆资料待补');
  if (!trip.start.photo) issues.push('出发照片待补');
  if (!trip.end) return [...issues, '行程未结束'];
  if (!trip.end.photo) issues.push('到达照片待补');
  if ([trip.start, trip.end].some((point) => !['设备定位', '演示定位'].includes(locationStatus(point)))) {
    issues.push('地点待核');
  }
  if (trip.end.reading == null || trip.start.reading == null) issues.push('待读数');
  else if (distance(trip) == null) issues.push('里程异常');
  if (trip.expenses.some((expense) => expense.pending || !expense.files.length)) issues.push('费用凭证待补');
  if (!trip.noExpense && !trip.expenses.length) issues.push('费用待确认');
  return issues;
}

export function totals(trips: Trip[]) {
  return trips.reduce((total, trip) => {
    total.distance = Math.round((total.distance + (distance(trip) ?? 0)) * 100) / 100;
    for (const expense of trip.expenses) {
      if (expense.type === 'parking') total.parking += expense.cents ?? 0;
      else total.toll += expense.cents ?? 0;
      if (expense.pending || !expense.files.length) total.pending++;
    }
    return total;
  }, { distance: 0, toll: 0, parking: 0, pending: 0 });
}

export function money(cents: number) {
  return (cents / 100).toFixed(2);
}

export function exampleFile(kind: string): Attachment {
  return { id: 'demo-' + kind, name: kind + '-示例.png', mime: 'image/png' };
}

export function exampleData(today = new Date()): Dataset {
  const vehicle: Vehicle = {
    id: 'V-DEMO01', plate: '苏J · 8A216', model: '丰田 凯美瑞', employee: '陈明（示例）', owner: '陈明（示例）',
    files: {
      invoice: exampleFile('invoice'), license: exampleFile('license'),
      front: exampleFile('front'), rear: exampleFile('rear'),
    },
  };
  const point = (offset: number, hour: number, minute: number, place: string, reading: number, photo: string): Checkpoint => {
    const date = new Date(today);
    date.setDate(Math.max(1, date.getDate() - offset));
    date.setHours(hour, minute, 0, 0);
    return { at: date.toISOString(), place, photo: exampleFile(photo), reading, source: 'demo', note: '' };
  };
  const first: Trip = {
    id: 'T-DEMO01', vehicleId: vehicle.id, purpose: '客户现场设备巡检', ding: 'DING-202612-018',
    start: point(1, 9, 12, '盐城 · 总部办公楼', 12340, 'start'),
    end: point(1, 11, 28, '大丰 · 客户园区', 12393, 'end'), noExpense: false, expenses: [],
  };
  first.expenses = [
    { id: 'F-DEMO01', type: 'etc', cents: 2800, day: localDay(new Date(first.start.at)), reference: 'ETC-DEMO-01', note: '盐城东 → 大丰', files: [exampleFile('etc')], pending: false },
    { id: 'F-DEMO02', type: 'parking', cents: 800, day: localDay(new Date(first.start.at)), reference: '', note: '客户园区停车', files: [exampleFile('parking')], pending: false },
  ];
  const second: Trip = {
    id: 'T-DEMO02', vehicleId: vehicle.id, purpose: '试验场项目沟通', ding: 'DING-202612-015',
    start: point(3, 13, 42, '盐城 · 总部办公楼', 12212, 'secondStart'),
    end: point(3, 15, 10, '盐城 · 试验场', 12246, 'secondEnd'), noExpense: false,
    expenses: [
      { id: 'F-DEMO03', type: 'etc', cents: null, day: localDay(new Date(point(3, 13, 42, '', 0, 'secondStart').at)), reference: '', note: '等待 ETC 账单', files: [], pending: true },
    ],
  };
  return { vehicles: [vehicle], trips: [first, second] };
}

export function initialData(web: boolean): AppData {
  return { mode: web ? 'demo' : 'real', demo: exampleData(), real: { vehicles: [], trips: [] } };
}
