import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { imageSize } from 'image-size';
import { demoImages } from '../src/demoImages';

const photo = {
  name: '测试附件.png',
  mimeType: 'image/png',
  buffer: Buffer.from(demoImages.start, 'base64'),
};

const webpPhoto = {
  name: '停车凭证.webp',
  mimeType: 'image/webp',
  buffer: Buffer.from('UklGRnQAAABXRUJQVlA4IGgAAADQAwCdASogABIAPm0ylUekIyIhKAgAgA2JYwDE6f/gHo1vEqYSwAAA/vfn3x8SuBZ6ixYcdf/6aRsv/hHU7G/nx6//KRMw6avIu8OWNp/1O//60ROpv/AAuet4FVIV1ADlt92oNwAAAA==', 'base64'),
};
const invoice = {
  name: '测试购车发票.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n% Evidence fixture\n%%EOF\n'),
};

function verifyPhotos(workbook: Record<string, Uint8Array>, expectedCount: number) {
  const photoSheet = strFromU8(workbook['xl/worksheets/sheet4.xml']);
  const drawing = strFromU8(workbook['xl/drawings/drawing4.xml']);
  expect(strFromU8(workbook['xl/workbook.xml'])).toContain('照片凭证');
  expect(photoSheet).toContain('出发仪表盘');
  expect(photoSheet).toContain('到达仪表盘');
  expect(drawing.match(/<xdr:oneCellAnchor>/g)).toHaveLength(expectedCount);
  expect(drawing).not.toContain('srcRect');
  expect(Buffer.from(workbook['xl/media/image4-1.png'])).toEqual(photo.buffer);
  const jpg = Object.keys(workbook).find((name) => name.startsWith('xl/media/') && name.endsWith('.jpg'));
  expect(jpg).toBeDefined();
  expect(imageSize(workbook[jpg!])).toMatchObject({ width: 32, height: 18 });
  return photoSheet;
}

async function attach(page: Page, label: string, savedLabel = label, file = photo) {
  await page.getByRole('button', { name: '添加' + label, exact: true }).click();
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '选择本机文件' }).click();
  await (await picker).setFiles(file);
  await expect(page.getByRole('button', { name: '更换' + savedLabel, exact: true })).toBeVisible();
}

test('车辆四份材料、两端定位拍照、ETC 补录、手工钉钉关联和 Excel 凭证包', async ({ page, context }, run) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 33.3475, longitude: 120.1635, accuracy: 24 });
  await page.goto('/');
  await page.getByRole('button', { name: '演示模式' }).click();
  await page.getByRole('button', { name: '新增车辆' }).click();
  await page.getByLabel('车牌号', { exact: true }).fill('苏JQA256');
  await page.getByLabel('车辆所有人', { exact: true }).fill('车主甲');
  await page.getByLabel('申报员工', { exact: true }).fill('员工乙');
  await attach(page, '购车发票', '购车发票', invoice);
  for (const label of ['行驶证', '车头照片', '车尾照片']) await attach(page, label);
  await page.getByRole('button', { name: '保存车辆档案' }).click();
  await expect(page.getByText('苏JQA256')).toBeVisible();
  await page.getByRole('tab', { name: '用车首页' }).click();
  await page.getByRole('button', { name: '开始用车', exact: true }).click();
  await page.getByLabel('用车事由', { exact: true }).fill('例行现场验收');
  await page.getByLabel('钉钉申请编号或链接（选填）').fill('DD-MF-QA01');
  await attach(page, '出发仪表盘照片');
  await expect(page.getByText(/33\.34750, 120\.16350/)).toBeVisible();
  await page.getByRole('button', { name: '保存出发记录' }).click();
  await expect(page.getByText('进行中', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('DD-MF-QA01')).toBeVisible();
  await context.setGeolocation({ latitude: 33.1925, longitude: 120.4425, accuracy: 28 });
  await page.getByRole('button', { name: '结束用车' }).click();
  await attach(page, '到达仪表盘照片');
  await expect(page.getByText(/33\.19250, 120\.44250/)).toBeVisible();
  await page.getByRole('button', { name: '保存到达记录' }).click();
  await expect(page.getByText('待读数或复核')).toBeVisible();
  await page.getByRole('button', { name: '补录出发' }).click();
  await page.getByLabel('仪表读数（选填）').fill('12340');
  await page.getByRole('button', { name: '保存补录' }).click();
  await page.getByRole('button', { name: '补录到达' }).click();
  await page.getByLabel('仪表读数（选填）').fill('12393');
  await page.getByRole('button', { name: '保存补录' }).click();
  await expect(page.getByText('53 km', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '补录费用' }).click();
  await page.getByRole('checkbox', { name: 'ETC 待出账或凭证稍后补录' }).check();
  await page.getByRole('button', { name: '保存费用' }).click();
  await page.getByRole('button', { name: '编辑 ETC 待出账' }).click();
  await page.getByLabel('实付金额（元）').fill('28.00');
  await page.getByLabel('交易编号（选填）').fill('ETC-QA001');
  await attach(page, '费用凭证', '凭证 1');
  await page.getByRole('button', { name: '保存费用' }).click();
  await page.getByRole('button', { name: '编辑 ETC 28.00' }).waitFor();
  await page.getByRole('button', { name: '补录费用' }).click();
  await page.getByRole('button', { name: '停车费', exact: true }).click();
  await page.getByLabel('实付金额（元）').fill('8.00');
  await attach(page, '费用凭证', '凭证 1', webpPhoto);
  await attach(page, '另一份凭证', '凭证 2');
  await page.getByRole('button', { name: '保存费用' }).click();
  await page.getByRole('button', { name: '编辑 停车费 8.00' }).waitFor();

  await page.getByRole('tab', { name: '汇总导出' }).click();
  await page.getByRole('checkbox', { name: '纳入车辆档案材料' }).check();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出核算包 ZIP' }).click();
  const download = await downloading;
  const target = run.outputPath('核算样例.zip');
  await download.saveAs(target);
  const zip = unzipSync(await readFile(target));
  const names = Object.keys(zip);
  expect(names.filter((name) => name.startsWith('用车凭证/'))).toHaveLength(5);
  expect(names.filter((name) => name.startsWith('车辆档案/'))).toHaveLength(5);
  const workbook = unzipSync(zip[names.find((name) => name.endsWith('.xlsx'))!]);
  const summary = strFromU8(workbook['xl/worksheets/sheet1.xml']);
  const trips = strFromU8(workbook['xl/worksheets/sheet2.xml']);
  const fees = strFromU8(workbook['xl/worksheets/sheet3.xml']);
  expect(summary).toContain('<v>53</v>');
  expect(summary).toContain('<v>28</v>');
  expect(summary).toContain('<v>8</v>');
  expect(trips).toContain('DD-MF-QA01');
  expect(trips).toContain('33.347500, 120.163500');
  expect(trips).toContain('33.192500, 120.442500');
  expect(fees).toContain('ETC-QA001');
  expect(fees.match(/<row r=/g)).toHaveLength(3);
  expect(verifyPhotos(workbook, 8)).toContain('PDF 原件见核算包');
  const originalWebp = names.find((name) => name.endsWith(webpPhoto.name));
  const originalPdf = names.find((name) => name.endsWith(invoice.name));
  expect(originalWebp).toBeDefined();
  expect(originalPdf).toBeDefined();
  expect(Buffer.from(zip[originalWebp!])).toEqual(webpPhoto.buffer);
  expect(Buffer.from(zip[originalPdf!])).toEqual(invoice.buffer);

  await page.getByRole('checkbox', { name: '纳入车辆档案材料' }).uncheck();
  const downloadingExcel = page.waitForEvent('download');
  await page.getByRole('button', { name: '仅导出 Excel' }).click();
  const excelDownload = await downloadingExcel;
  const excelPath = run.outputPath('独立照片凭证.xlsx');
  await excelDownload.saveAs(excelPath);
  expect(verifyPhotos(unzipSync(await readFile(excelPath)), 5)).not.toContain('车头照片');
  expect(errors).toEqual([]);
});

test('用车首页和底部导航保持手机布局', async ({ page }, run) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '用车记录' })).toBeVisible();
  await expect(page.getByText('客户现场设备巡检')).toBeVisible();
  const navigation = await page.getByRole('tablist').boundingBox();
  expect(navigation?.width).toBeLessThanOrEqual(432);
  expect(navigation?.y).toBeGreaterThan(700);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('tab', { name: '车辆档案' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: run.outputPath('手机预览.png'), fullPage: true });
});
