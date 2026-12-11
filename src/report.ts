import { strToU8, zipSync } from 'fflate';
import {
  Attachment, Checkpoint, Dataset, Mode, Trip, Vehicle, clock, distance, documents,
  feeTypes, localDay, locationStatus, totals, tripIssues,
} from './model';
import { attachmentBytes } from './storage';

type Cell = string | number | null | { formula: string; cache?: number };
type Sheet = { name: string; rows: Cell[][]; widths: number[] };

function xml(value: string) {
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

const xmlStart = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const sheetType = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationship = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const relationships = 'http://schemas.openxmlformats.org/package/2006/relationships';

function worksheet(sheet: Sheet) {
  const end = String.fromCharCode(64 + sheet.rows[0].length) + sheet.rows.length;
  const columns = sheet.widths.map((width, index) =>
    `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('');
  const rows = sheet.rows.map((row, rowIndex) => {
    const cells = row.map((cell, column) => {
      const address = String.fromCharCode(65 + column) + (rowIndex + 1);
      if (cell === null) return `<c r="${address}"/>`;
      if (typeof cell === 'number') return `<c r="${address}"><v>${cell}</v></c>`;
      if (typeof cell === 'object') {
        const cache = cell.cache == null ? '' : `<v>${cell.cache}</v>`;
        return `<c r="${address}"><f>${xml(cell.formula)}</f>${cache}</c>`;
      }
      return `<c r="${address}" t="inlineStr"${rowIndex === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${xml(cell)}</t></is></c>`;
    }).join('');
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join('');
  return `${xmlStart}<worksheet xmlns="${sheetType}"><dimension ref="A1:${end}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columns}</cols><sheetData>${rows}</sheetData><autoFilter ref="A1:${end}"/></worksheet>`;
}

function workbook(sheets: Sheet[]) {
  const entries: Record<string, Uint8Array> = {};
  const references = sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
  const types = `${xmlStart}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${references}</Types>`;
  entries['[Content_Types].xml'] = strToU8(types);
  entries['_rels/.rels'] = strToU8(`${xmlStart}<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${relationship}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  const workbookSheets = sheets.map((sheet, i) => `<sheet name="${xml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
  entries['xl/workbook.xml'] = strToU8(`${xmlStart}<workbook xmlns="${sheetType}" xmlns:r="${relationship}"><sheets>${workbookSheets}</sheets><calcPr calcMode="auto" fullCalcOnLoad="1"/></workbook>`);
  const sheetRels = sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${relationship}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('');
  entries['xl/_rels/workbook.xml.rels'] = strToU8(`${xmlStart}<Relationships xmlns="${relationships}">${sheetRels}<Relationship Id="rId${sheets.length + 1}" Type="${relationship}/styles" Target="styles.xml"/></Relationships>`);
  entries['xl/styles.xml'] = strToU8(`${xmlStart}<styleSheet xmlns="${sheetType}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF204AA5"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  sheets.forEach((sheet, i) => { entries[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(worksheet(sheet)); });
  return zipSync(entries, { level: 6 });
}

function atTime(at: string) {
  return localDay(new Date(at)) + ' ' + clock(at);
}

function pointLocation(point: Checkpoint) {
  const { coordinates } = point;
  if (!coordinates) return point.place;
  return [point.place, `${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)}`,
    coordinates.accuracy == null ? '' : `约 ${Math.round(coordinates.accuracy)} m`,
    '定位于 ' + atTime(coordinates.at)].filter(Boolean).join(' · ');
}

async function archiveVehicle(vehicle: Vehicle, mode: Mode, entries: Record<string, Uint8Array>) {
  const folder = '车辆档案/' + vehicle.id + '/';
  const manifest = [
    mode === 'demo' ? '演示档案' : '车辆电子档案', '编号 ' + vehicle.id, '车牌 ' + vehicle.plate,
    '车型 ' + vehicle.model, '所有人 ' + vehicle.owner, '申报员工 ' + vehicle.employee,
  ];
  for (const [key, label] of documents) {
    const attachment = vehicle.files[key];
    if (attachment) entries[folder + label + '-' + attachment.name] = await attachmentBytes(attachment);
    manifest.push(label + (attachment ? ' 已附' : ' 待补'));
  }
  entries[folder + '档案信息.txt'] = strToU8(manifest.join('\n'));
}

export async function vehicleArchive(vehicle: Vehicle, mode: Mode) {
  const entries: Record<string, Uint8Array> = {};
  await archiveVehicle(vehicle, mode, entries);
  return zipSync(entries);
}

export async function buildReport(data: Dataset, trips: Trip[], from: string, to: string, mode: Mode, includeVehicles: boolean) {
  const attached: Record<string, Uint8Array> = {};
  const tripRows: Cell[][] = [['行程编号', '员工', '车牌', '档案编号', '归属日', '用车事由', '钉钉申请',
    '出发时间', '出发位置', '出发定位状态', '出发照片', '出发里程 km', '到达时间', '到达位置',
    '到达定位状态', '到达照片', '到达里程 km', '行程里程 km', '核定里程 km', '待核项目', '备注']];
  const feeRows: Cell[][] = [['费用编号', '行程编号', '档案编号', '费用类型', '交易日', '实付金额 元',
    '核定金额 元', '交易号', '附件索引', '状态', '备注']];
  const summaryRows: Cell[][] = [['员工','车牌','车辆档案','结算期间','行程数','已知里程 km','实付过路费 元',
    '实付停车费 元','核定里程 km','核定过路费 元','核定停车费 元','待核行程数']];

  async function evidencePath(file: Attachment | undefined, folder: string, prefix: string) {
    if (!file) return '';
    const key = folder + prefix + '-' + file.name;
    attached[key] = await attachmentBytes(file);
    return key;
  }
  for (const trip of trips) {
    const vehicle = data.vehicles.find(({ id }) => id === trip.vehicleId);
    const row = tripRows.length + 1;
    const folder = '用车凭证/' + trip.id + '/';
    const startPhoto = await evidencePath(trip.start.photo, folder, '出发');
    const endPhoto = await evidencePath(trip.end?.photo, folder, '到达');
    const notes = [trip.start.note, trip.end?.note,
      trip.start.amendedAt && '出发补录 ' + atTime(trip.start.amendedAt),
      trip.end?.amendedAt && '到达补录 ' + atTime(trip.end.amendedAt)].filter(Boolean).join(' / ');
    tripRows.push([
      trip.id, vehicle?.employee || '', vehicle?.plate || '', trip.vehicleId,
      localDay(new Date(trip.start.at)), trip.purpose, trip.ding,
      atTime(trip.start.at), pointLocation(trip.start), locationStatus(trip.start), startPhoto, trip.start.reading,
      trip.end ? atTime(trip.end.at) : '', trip.end ? pointLocation(trip.end) : '',
      trip.end ? locationStatus(trip.end) : '', endPhoto, trip.end?.reading ?? null,
      { formula: `IF(OR(COUNT(L${row},Q${row})<2,Q${row}<L${row}),"",ROUND(Q${row}-L${row},2))`, cache: distance(trip) ?? undefined },
      null, tripIssues(trip, vehicle).join(' / '), notes,
    ]);
    for (const fee of trip.expenses) {
      const paths = [];
      for (const [i, file] of fee.files.entries()) {
        paths.push(await evidencePath(file, folder, fee.id + '-' + (i + 1)));
      }
      feeRows.push([fee.id, trip.id, trip.vehicleId, feeTypes[fee.type], fee.day, fee.cents == null ? null : fee.cents / 100,
        null, fee.reference, paths.join('\n'), fee.pending || !fee.files.length ? '待补凭证' : '已附凭证', fee.note]);
    }
  }

  const vehicleIds = new Set(trips.map(({ vehicleId }) => vehicleId));
  for (const vehicle of data.vehicles.filter(({ id }) => vehicleIds.has(id))) {
    const vehicleTrips = trips.filter(({ vehicleId }) => vehicleId === vehicle.id);
    const sum = totals(vehicleTrips);
    const row = summaryRows.length + 1;
    const tripEnd = Math.max(2, tripRows.length);
    const feeEnd = Math.max(2, feeRows.length);
    const km = (column: string) => `SUMIF('用车明细'!D2:D${tripEnd},C${row},'用车明细'!${column}2:${column}${tripEnd})`;
    const fee = (column: string, parking: boolean) => `SUMIFS('费用明细'!${column}2:${column}${feeEnd},'费用明细'!C2:C${feeEnd},C${row},'费用明细'!D2:D${feeEnd},"${parking ? '' : '<>'}停车费")`;
    summaryRows.push([vehicle.employee, vehicle.plate, vehicle.id, from + ' 至 ' + to, vehicleTrips.length,
      { formula: km('R'), cache: sum.distance },
      { formula: fee('F', false), cache: sum.toll / 100 },
      { formula: fee('F', true), cache: sum.parking / 100 },
      { formula: km('S'), cache: 0 }, { formula: fee('G', false), cache: 0 }, { formula: fee('G', true), cache: 0 },
      vehicleTrips.filter((trip) => tripIssues(trip, vehicle).length).length,
    ]);
    if (includeVehicles) await archiveVehicle(vehicle, mode, attached);
  }

  const excel = workbook([
    { name: '核算汇总', rows: summaryRows, widths: [19, 17, 27, 28, 11, 15, 16, 16, 15, 17, 17, 15] },
    { name: '用车明细', rows: tripRows, widths: [28, 16, 15, 28, 16, 25, 25, 22, 31, 18, 35, 16, 22, 31, 18, 35, 16, 16, 16, 29, 29] },
    { name: '费用明细', rows: feeRows, widths: [28, 28, 28, 13, 17, 18, 18, 24, 38, 17, 26] },
  ]);
  const now = new Date();
  const name = `${mode === 'demo' ? '演示-' : ''}私车公用-${from}-至-${to}-${localDay(now)}-${clock(now.toISOString()).replace(':', '')}-${String(now.getSeconds()).padStart(2, '0')}`;
  attached[name + '.xlsx'] = excel;
  attached['核算说明.txt'] = strToU8([
    mode === 'demo' ? '此包包含合成示例资料，仅供演示。' : '此包包含电子用车凭证，请按公司方式转交核算人。',
    '生成时间 ' + now.toISOString(),
    '用车明细可补填两端仪表读数，行程里程计算使用表内公式。',
    '核定里程及核定费用请在明细填写，汇总页会随明细计算。',
    '从附件索引所列的相对路径查看原始凭证。',
  ].join('\n'));
  return { name, excel, zip: zipSync(attached, { level: 3 }) };
}
