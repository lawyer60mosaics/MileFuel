import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  Checkpoint, Trip, clock, displayDate, distance, feeTypes, inPeriod, localDay, locationStatus, money,
  periodNow, totals, tripIssues, validDay, vehicleProgress,
} from './model';
import { editTripRoute, pointSummary, tripRoute } from './forms';
import { buildReport } from './report';
import { useAction, useData } from './state';
import { shareFile } from './storage';
import {
  Badge, Button, Choices, Empty, Field, Heading, Icon, IconBox, MediaPreview, Message, Panel,
  Toggle, colors, common,
} from './ui';

export function Dashboard() {
  const { data } = useData();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= 1120;
  const active = data.trips.find((trip) => !trip.end);
  const selected = active ? data.vehicles.find(({ id }) => active.vehicleId === id) : data.vehicles[0];
  const dates = periodNow();
  const month = inPeriod(data.trips, dates.from, dates.to);
  const tally = totals(month);
  const pending = month.filter((trip) => tripIssues(trip, data.vehicles.find(({ id }) => trip.vehicleId === id)).length).length;
  const open = () => {
    if (active) router.push(tripRoute(active.id));
    else if (!selected) router.push('/vehicles/new');
    else router.push('/trips/start');
  };
  const hero = <View style={s.hero}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={s.heroGlow} /><View style={s.roadOuter} /><View style={s.roadMiddle} />
      <View style={s.roadInner} /><View style={s.roadDash1} /><View style={s.roadDash2} />
      <View style={s.roadPin}><Icon name="navigate" color={colors.mint} size={26} /></View>
    </View>
    <View style={s.heroContent}>
      <View style={s.heroStatus}><View style={s.statusDot} /><Text style={s.heroStatusText}>{active ? '行程进行中' : '出发前'}</Text></View>
      <Text style={s.heroTitle}>{active ? active.purpose : '开始一次用车'}</Text>
      <Text style={s.heroCaption}>{selected ? `${selected.plate}${selected.model ? '  /  ' + selected.model : ''}` : '添加车辆档案后开始记录'}</Text>
      <View style={{ alignSelf: 'flex-start', marginTop: 7 }}>
        <Button kind="white" label={active ? '查看当前行程' : selected ? '开始用车' : '新增车辆'} icon={active ? 'arrow-forward' : 'navigate-outline'} onPress={open} />
      </View>
    </View>
  </View>;

  return <View style={common.stack}>
    <Heading title="用车记录" note={displayDate()} />
    <View style={[s.feature, wide && { flexDirection: 'row', alignItems: 'stretch' }]}>
      <View style={wide ? { flex: 1.6, minWidth: 0 } : undefined}>{hero}</View>
      <View style={wide ? { flex: 1, minWidth: 0 } : undefined}>
        <View style={[s.period, wide && { flex: 1 }]}>
          <View style={common.between}>
            <View style={s.titleWithIcon}><Icon name="calendar-outline" size={18} color={colors.blue} /><Text style={common.h2}>本月概览</Text></View>
            <Button kind="quiet" compact label="看汇总" icon="chevron-forward" onPress={() => router.navigate('/reports')} />
          </View>
          <View style={s.metrics}>
            <Metric label="已记录里程" value={String(tally.distance)} unit="km" />
            <View style={s.metricDivider} /><Metric label="用车次数" value={String(month.length)} unit="趟" />
          </View>
          <View style={s.periodNote}><View style={[s.statusDot, { backgroundColor: pending ? '#DC9A38' : '#38A989' }]} />
            <Text style={common.note}>{pending ? `${pending} 趟待核对` : month.length ? '本月材料已齐备' : '保存行程后生成月度汇总'}</Text></View>
        </View>
      </View>
    </View>
    <View style={common.between}>
      <Text style={common.h2}>最近行程</Text>
      {data.trips.length ? <Button kind="quiet" compact label="全部记录" icon="chevron-forward" onPress={() => router.push('/trips')} /> : null}
    </View>
    <TripList trips={data.trips.slice(0, 4)} />
  </View>;
}

function Metric({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return <View style={s.metric}><Text style={s.metricLabel}>{label}</Text>
    <View style={s.metricValueRow}><Text style={s.metricValue}>{value}</Text>{unit ? <Text style={s.unit}>{unit}</Text> : null}</View></View>;
}

function TripList({ trips }: { trips: Trip[] }) {
  const { data } = useData();
  return <View style={s.recordList}>
    {!trips.length ? <Empty title="还没有用车记录" note="开始一次用车后，出发和到达凭证会保存在这里。" icon="navigate-circle-outline" /> : null}
    {trips.map((trip, i) => {
      const vehicle = data.vehicles.find(({ id }) => trip.vehicleId === id);
      const km = distance(trip);
      const issues = tripIssues(trip, vehicle);
      return <Pressable key={trip.id} accessibilityRole="button" accessibilityLabel={'查看行程 ' + trip.purpose}
        onPress={() => router.push(tripRoute(trip.id))} style={({ pressed }) => [s.record, i !== 0 && s.recordBorder, pressed && { backgroundColor: '#F7F9FF' }]}>
        <IconBox name={trip.end ? 'trail-sign-outline' : 'navigate-outline'} color={trip.end ? 'blue' : 'green'} />
        <View style={s.recordContent}>
          <Text style={s.recordTitle} numberOfLines={1}>{trip.purpose}</Text>
          <Text style={s.recordMeta} numberOfLines={1}>{pointSummary(trip.start)}{trip.end ? '  →  ' + pointSummary(trip.end) : ''}</Text>
          <Text style={s.recordMeta}>{localDay(new Date(trip.start.at))} · {vehicle?.plate || '车辆未找到'}</Text>
        </View>
        <View style={s.recordRight}>
          <Text style={s.recordDistance}>{km == null ? '—' : `${km} km`}</Text>
          <Badge tone={!trip.end ? 'blue' : issues.length ? 'orange' : 'green'}>{!trip.end ? '进行中' : issues.length ? '待核对' : '材料齐备'}</Badge>
        </View>
        <Icon name="chevron-forward" size={16} color={colors.soft} />
      </Pressable>;
    })}
  </View>;
}

export function TripHistory() {
  const { data } = useData();
  const [filter, setFilter] = useState('all');
  const trips = data.trips.filter((trip) => filter === 'all' || (filter === 'open' ? !trip.end : !!trip.end));
  return <View style={common.stack}>
    <Heading title="全部记录" note={`共 ${trips.length} 趟`} back={() => router.navigate('/')} />
    <Choices options={[{ value: 'all', label: '全部' }, { value: 'open', label: '进行中' }, { value: 'closed', label: '已结束' }]} value={filter} onChange={setFilter} />
    <TripList trips={trips} />
  </View>;
}

export function Vehicles() {
  const { data } = useData();
  return <View style={common.stack}>
    <Heading title="车辆档案" note={`已建立 ${data.vehicles.length} 个电子档案`}
      action={<Button label="新增车辆" icon="add" onPress={() => router.push('/vehicles/new')} />} />
    <Panel>
      {!data.vehicles.length ? <Empty title="还没有车辆档案" note="添加购车发票、行驶证和车头车尾照片，后续用车可直接选车。" icon="car-sport-outline" /> : null}
      {data.vehicles.map((vehicle, index) => {
        const completed = vehicleProgress(vehicle);
        return <Pressable key={vehicle.id} accessibilityRole="button" accessibilityLabel={'查看车辆 ' + vehicle.plate}
          onPress={() => router.push({ pathname: '/vehicles/[id]', params: { id: vehicle.id } })}
          style={[s.vehicleRow, index !== 0 && s.recordBorder]}>
          <IconBox name="car-sport-outline" />
          <View style={s.recordContent}><Text style={s.recordTitle}>{vehicle.plate}</Text>
            <Text style={s.recordMeta}>{vehicle.model ? vehicle.model + ' · ' : ''}{vehicle.employee}</Text></View>
          <Badge tone={completed === 4 ? 'green' : 'orange'}>{completed === 4 ? '材料齐备' : `${completed} / 4 项`}</Badge>
          <Icon name="chevron-forward" size={16} />
        </Pressable>;
      })}
    </Panel>
  </View>;
}

function EvidencePoint({ trip, point, finish }: { trip: Trip; point?: Checkpoint; finish: boolean }) {
  const [preview, setPreview] = useState(false);
  const label = finish ? '到达' : '出发';
  return <View style={s.evidencePoint}>
    <View style={s.evidenceBody}>
      <IconBox name={finish ? 'flag-outline' : 'navigate-outline'} color={finish ? 'green' : 'blue'} />
      <View style={s.recordContent}>
        <Text style={common.h3}>{label} · {point ? clock(point.at) : '未记录'}</Text>
        <Text style={common.note}>{point ? pointSummary(point) : '到达后记录仪表盘与地点'}</Text>
        {point ? <Text style={s.recordMeta}>{locationStatus(point)} · {point.reading !== null ? point.reading + ' km' : '待读数'}{point.amendedAt ? ' · 已补录' : ''}</Text> : null}
      </View>
    </View>
    {point ? <View style={common.row}>
      {point.photo ? <Button label={label + '照片'} icon="image-outline" compact kind="secondary" onPress={() => setPreview(true)} /> : <Badge tone="orange">照片待补</Badge>}
      <Button label={'补录' + label} kind="quiet" compact onPress={() => router.push(editTripRoute(trip.id, finish ? 'finish' : 'start'))} />
    </View> : null}
    {preview ? <MediaPreview file={point?.photo} close={() => setPreview(false)} /> : null}
  </View>;
}

export function TripDetails({ trip }: { trip: Trip }) {
  const { data, change } = useData();
  const action = useAction();
  const vehicle = data.vehicles.find(({ id }) => trip.vehicleId === id);
  const issues = tripIssues(trip, vehicle);
  const km = distance(trip);
  const setNoExpense = () => action.run(async () => change((current) => ({
    ...current, trips: current.trips.map((row) => row.id === trip.id ? { ...row, noExpense: !row.noExpense } : row),
  })));

  return <View style={common.stack}>
    <Heading title={trip.purpose} note={`${vehicle?.plate || '车辆未找到'} · ${localDay(new Date(trip.start.at))}`} back={() => router.navigate('/')}
      action={!trip.end ? <Button label="结束用车" icon="flag-outline" onPress={() => router.push(editTripRoute(trip.id, 'finish'))} /> : undefined} />
    <Panel>
      <View style={common.between}><Text style={common.h2}>行程取证</Text>
        <Badge tone={!trip.end ? 'blue' : issues.length ? 'orange' : 'green'}>{!trip.end ? '进行中' : issues.length ? '待核对' : '材料齐备'}</Badge></View>
      <View style={s.pointGrid}><EvidencePoint trip={trip} point={trip.start} finish={false} />
        <EvidencePoint trip={trip} point={trip.end} finish /></View>
      <View style={s.distanceBar}>
        <Text style={common.h3}>行程里程</Text><Text style={s.recordDistance}>{km == null ? '待读数或复核' : km + ' km'}</Text>
      </View>
      {issues.length ? <View style={common.row}>{issues.map((issue) => <Badge tone="orange" key={issue}>{issue}</Badge>)}</View> : null}
    </Panel>
    <Panel>
      <View style={common.between}>
        <View style={common.flex}><Text style={common.h2}>钉钉申请</Text><Text selectable style={common.note}>{trip.ding || '未关联'}</Text></View>
        <Button kind="secondary" compact label="编辑关联" icon="link-outline" onPress={() => router.push(editTripRoute(trip.id, 'info'))} />
      </View>
    </Panel>
    <Panel>
      <View style={common.between}><Text style={common.h2}>费用凭证</Text><Button kind="secondary" compact label="补录费用" icon="add" onPress={() => router.push(editTripRoute(trip.id, 'fee'))} /></View>
      {trip.expenses.length ? trip.expenses.map((fee) =>
        <Pressable onPress={() => router.push(editTripRoute(trip.id, 'fee', fee.id))} accessibilityRole="button"
          accessibilityLabel={`编辑 ${feeTypes[fee.type]} ${fee.cents == null ? '待出账' : money(fee.cents)}`} style={s.feeRow} key={fee.id}>
          <IconBox name={fee.type === 'parking' ? 'car-outline' : 'receipt-outline'} color={fee.pending ? 'orange' : 'blue'} />
          <View style={s.recordContent}><Text style={common.h3}>{feeTypes[fee.type]}{fee.cents === null ? '' : ' · ¥' + money(fee.cents)}</Text>
            <Text style={common.note}>{fee.day}{fee.reference ? ' · ' + fee.reference : ''}</Text></View>
          <Badge tone={fee.pending ? 'orange' : 'green'}>{fee.pending ? '待补凭证' : `${fee.files.length} 份凭证`}</Badge>
          <Icon name="chevron-forward" size={16} />
        </Pressable>) : <Toggle label="本次无过路费或停车费" value={trip.noExpense} onChange={setNoExpense} />}
      <Message text={action.error} />
    </Panel>
    <Text style={common.note}>行程编号 {trip.id}</Text>
  </View>;
}

export function Reports() {
  const { data, mode } = useData();
  const dates = periodNow();
  const [from, setFrom] = useState(dates.from);
  const [to, setTo] = useState(dates.to);
  const [vehicle, setVehicle] = useState('');
  const [include, setInclude] = useState(false);
  const [message, setMessage] = useState('');
  const exporter = useAction();
  const trips = inPeriod(data.trips, from, to, vehicle);
  const tally = totals(trips);
  const pending = trips.filter((trip) => tripIssues(trip, data.vehicles.find(({ id }) => trip.vehicleId === id)).length).length;
  const dateError = !validDay(from) || !validDay(to) || from > to;
  function download(kind: 'zip' | 'excel') {
    setMessage('');
    void exporter.run(async () => {
      const report = await buildReport(data, trips, from, to, mode, include);
      if (kind === 'zip') await shareFile(report.name + '.zip', report.zip, 'application/zip');
      else await shareFile(report.name + '.xlsx', report.excel, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      setMessage(Platform.OS === 'web' ? '已生成导出文件，请查看浏览器下载。' : '导出文件已生成。');
    });
  }
  return <View style={common.stack}>
    <Heading title="汇总导出" note="按出发日期归集。核算包包含明细和对应凭证。" />
    <Panel title="结算范围">
      <View style={common.row}>
        <View style={[common.flex, { minWidth: 125 }]}><Field label="开始日期" placeholder="YYYY-MM-DD" value={from} maxLength={10} onChangeText={setFrom} /></View>
        <View style={[common.flex, { minWidth: 125 }]}><Field label="结束日期" placeholder="YYYY-MM-DD" value={to} maxLength={10} onChangeText={setTo} /></View>
      </View>
      <Choices value={vehicle} onChange={setVehicle} options={[{ value: '', label: '全部车辆' }, ...data.vehicles.map((car) => ({ value: car.id, label: car.plate }))]} />
      <Message text={dateError ? '请填写有效的起止日期，格式为 YYYY-MM-DD。' : undefined} />
    </Panel>
    <Panel title="导出预览">
      <View style={s.exportMetrics}>
        <Metric label="用车次数" value={String(trips.length)} unit="趟" />
        <Metric label="已记录里程" value={String(tally.distance)} unit="km" />
        <Metric label="实付过路费" value={money(tally.toll)} unit="元" />
        <Metric label="实付停车费" value={money(tally.parking)} unit="元" />
      </View>
      {pending ? <View style={common.row}><Badge tone="orange">{`${pending} 趟待核对`}</Badge>
        <Text style={common.note}>未结束、待补和待读数记录也会列入明细。</Text></View> : null}
      <Toggle label="随包附上车辆档案材料" value={include} onChange={setInclude} />
      {mode === 'demo' ? <Text style={common.note}>当前为演示模式，导出文件会带「演示」标记。</Text> : null}
      <View style={common.row}>
        <Button label="导出核算包 ZIP" icon="download-outline" busy={exporter.busy} disabled={!trips.length || dateError} onPress={() => download('zip')} />
        <Button label="仅导出 Excel" icon="grid-outline" kind="secondary" disabled={exporter.busy || !trips.length || dateError} onPress={() => download('excel')} />
      </View>
      <Message text={exporter.error} />
      <Message text={message} success />
    </Panel>
  </View>;
}

const s = StyleSheet.create({
  feature: { gap: 15 },
  hero: { flex: 1, minHeight: 226, borderRadius: 18, backgroundColor: '#153775', overflow: 'hidden', padding: 24, justifyContent: 'center' },
  heroContent: { gap: 9, alignItems: 'flex-start', maxWidth: '86%' },
  heroStatus: { borderRadius: 7, backgroundColor: '#28519C', alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 9, paddingVertical: 5 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.mint },
  heroStatusText: { color: '#E1F6FF', fontSize: 11, fontWeight: '700' },
  heroTitle: { color: '#FFFFFF', fontSize: 31, lineHeight: 38, fontWeight: '800', letterSpacing: -.6 },
  heroCaption: { color: '#D5E6FD', fontSize: 13, lineHeight: 19, fontWeight: '500' },
  heroGlow: { position: 'absolute', height: 290, width: 265, borderRadius: 150, right: -53, top: -53, backgroundColor: '#1B4593' },
  roadOuter: { position: 'absolute', width: 190, height: 400, right: -41, top: -90, borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#557DC2', transform: [{ rotate: '35deg' }] },
  roadMiddle: { position: 'absolute', width: 154, height: 400, right: -27, top: -70, backgroundColor: '#204B9B', transform: [{ rotate: '35deg' }] },
  roadInner: { position: 'absolute', width: 101, height: 400, right: -10, top: -50, borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#7093CF', transform: [{ rotate: '35deg' }] },
  roadDash1: { position: 'absolute', width: 2, height: 28, right: 36, top: 28, backgroundColor: '#789BD5', transform: [{ rotate: '35deg' }] },
  roadDash2: { position: 'absolute', width: 2, height: 43, right: 105, top: 150, backgroundColor: '#789BD5', transform: [{ rotate: '35deg' }] },
  roadPin: { position: 'absolute', right: 45, top: 75, height: 55, width: 55, borderRadius: 28, backgroundColor: '#305AA4', borderWidth: 1, borderColor: '#638CCD', alignItems: 'center', justifyContent: 'center' },
  period: { borderRadius: 18, padding: 17, gap: 15, backgroundColor: '#FFFFFF', borderColor: colors.border, borderWidth: 1, justifyContent: 'space-between' },
  titleWithIcon: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  metrics: { flexDirection: 'row', alignItems: 'stretch', gap: 16 },
  metric: { flex: 1, minWidth: 82, gap: 6 },
  metricLabel: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  metricValueRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 3 },
  metricValue: { color: colors.ink, fontVariant: ['tabular-nums'], fontSize: 30, lineHeight: 32, fontWeight: '800', letterSpacing: -.8 },
  unit: { color: colors.muted, fontWeight: '600', fontSize: 12 },
  metricDivider: { width: 1, minHeight: 46, backgroundColor: colors.border },
  periodNote: { flexDirection: 'row', alignItems: 'center', gap: 7, borderTopWidth: 1, paddingTop: 11, borderColor: colors.border },
  recordList: { backgroundColor: '#FFFFFF', borderRadius: 16, borderColor: colors.border, borderWidth: 1, overflow: 'hidden' },
  record: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingHorizontal: 13, paddingVertical: 13, minHeight: 81 },
  recordBorder: { borderTopWidth: 1, borderColor: colors.border },
  recordContent: { flex: 1, minWidth: 0, gap: 3 },
  recordTitle: { fontWeight: '800', color: colors.ink, fontSize: 15, lineHeight: 20 },
  recordMeta: { fontSize: 12, lineHeight: 17, color: colors.muted },
  recordRight: { alignItems: 'flex-end', gap: 5 },
  recordDistance: { color: colors.ink, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  vehicleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  pointGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  evidencePoint: { flex: 1, minWidth: 200, gap: 9, padding: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 11 },
  evidenceBody: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  distanceBar: { backgroundColor: '#EDF3FF', borderRadius: 10, padding: 11, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  feeRow: { padding: 8, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  exportMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, backgroundColor: colors.canvas, borderRadius: 12, padding: 14 },
});
