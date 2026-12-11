import { router } from 'expo-router';
import { Dispatch, SetStateAction, useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import {
  Checkpoint, Expense, FeeType, Trip, Vehicle, clock, documents, expenseCents, feeTypes, id,
  localDay, locationStatus, odometerValue, validDay, vehicleProgress,
} from './model';
import { locate } from './media';
import { useAction, useData } from './state';
import { AttachmentInput, Badge, Button, Choices, Empty, Field, Heading, Message, Panel, Toggle, common } from './ui';
import { shareFile } from './storage';
import { vehicleArchive } from './report';

export const tripRoute = (tripId: string) => ({ pathname: '/trips/[id]' as const, params: { id: tripId } });
export const editTripRoute = (tripId: string, step: string, expenseId?: string) => ({
  pathname: '/trips/[id]/edit' as const, params: { id: tripId, step, ...(expenseId ? { expenseId } : {}) },
});

export function VehicleForm({ original }: { original?: Vehicle }) {
  const { mode, change } = useData();
  const action = useAction();
  const exporter = useAction();
  const [vehicle, setVehicle] = useState<Vehicle>(() => original ?? {
    id: id('V'), plate: '', model: '', owner: '', employee: '', files: {},
  });
  const update = (field: 'plate' | 'model' | 'owner' | 'employee') => (value: string) =>
    setVehicle((current) => ({ ...current, [field]: value }));
  const count = vehicleProgress(vehicle);

  const save = () => action.run(async () => {
    const normalized = { ...vehicle, plate: vehicle.plate.toUpperCase().replace(/\s/g, ''),
      model: vehicle.model.trim(), owner: vehicle.owner.trim(), employee: vehicle.employee.trim() };
    if (!normalized.plate || !normalized.owner || !normalized.employee) throw new Error('请填写车牌号、车辆所有人和申报员工。');
    const plateKey = (plate: string) => plate.replace(/[·.\s]/g, '').toUpperCase();
    await change((data) => {
      if (data.vehicles.some((current) => current.id !== vehicle.id && plateKey(current.plate) === plateKey(normalized.plate)
        && current.employee === normalized.employee)) throw new Error('该员工名下已有相同车牌的档案。');
      return { ...data, vehicles: original ? data.vehicles.map((current) => current.id === normalized.id ? normalized : current) : [...data.vehicles, normalized] };
    });
    router.replace('/vehicles');
  });

  return <View style={common.stack}>
    <Heading title={original ? '车辆档案详情' : '新增车辆档案'} back={() => router.navigate('/vehicles')}
      note={original ? original.id : '车辆材料可先保存，之后补齐。'} />
    <Panel title="车辆信息">
      <Field label="车牌号" placeholder="例如 苏J8A216" autoCapitalize="characters" maxLength={16} value={vehicle.plate} onChangeText={update('plate')} />
      <Field label="品牌车型（选填）" placeholder="例如 丰田 凯美瑞" maxLength={40} value={vehicle.model} onChangeText={update('model')} />
      <View style={common.row}>
        <View style={common.flex}><Field label="车辆所有人" value={vehicle.owner} maxLength={40} onChangeText={update('owner')} /></View>
        <View style={common.flex}><Field label="申报员工" value={vehicle.employee} maxLength={40} onChangeText={update('employee')} /></View>
      </View>
    </Panel>
    <Panel title="车辆材料" note={`已添加 ${count} / 4 项`}>
      {documents.map(([key, label, hint]) => <AttachmentInput key={key} title={label} hint={hint} file={vehicle.files[key]}
        pdf={key === 'invoice' || key === 'license'} sample={mode === 'demo' ? key : undefined}
        setFile={(file) => setVehicle((current) => ({ ...current, files: { ...current.files, [key]: file } }))} />)}
    </Panel>
    <Message text={action.error || exporter.error} />
    <View style={common.row}>
      <Button label={count === 4 ? '保存车辆档案' : '保存车辆草稿'} icon="checkmark" busy={action.busy} onPress={save} />
      {original ? <Button label="导出已保存档案" kind="secondary" icon="download-outline" busy={exporter.busy}
        onPress={() => exporter.run(async () => shareFile(`${mode === 'demo' ? '演示-' : ''}车辆档案-${original.id}.zip`, await vehicleArchive(original, mode), 'application/zip'))} /> : null}
    </View>
  </View>;
}

type PointDraft = {
  at: string;
  photo?: Checkpoint['photo'];
  reading: string;
  coordinates?: Checkpoint['coordinates'];
  place: string;
  note: string;
  demoLocation: boolean;
  deferred: boolean;
};

function pointDraft(point?: Checkpoint): PointDraft {
  return {
    at: point?.at || new Date().toISOString(), photo: point?.photo, reading: point?.reading?.toString() || '',
    coordinates: point?.coordinates, place: point?.place || '', note: point?.note || '',
    demoLocation: point?.source === 'demo', deferred: !!point && !point.photo,
  };
}

function savePoint(draft: PointDraft, amend: boolean): Checkpoint {
  const reading = odometerValue(draft.reading);
  if (reading != null && !Number.isFinite(reading)) throw new Error('请填写有效的仪表累计里程，最多保留两位小数。');
  if (!draft.photo && !draft.deferred) throw new Error('请添加仪表盘照片，或勾选稍后补录。');
  const source = draft.demoLocation ? 'demo' : draft.coordinates ? 'gps' : draft.place.trim() ? 'manual' : 'missing';
  return {
    at: draft.at, photo: draft.photo, reading, coordinates: draft.coordinates, source,
    place: draft.place.trim(), note: draft.note.trim(), ...(amend ? { amendedAt: new Date().toISOString() } : {}),
  };
}

function PointFields({ value, setValue, ending, amend }: {
  value: PointDraft; setValue: Dispatch<SetStateAction<PointDraft>>; ending: boolean; amend: boolean;
}) {
  const { mode } = useData();
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState('');
  const getLocation = useCallback(async () => {
    setLocating(true);
    setLocationNote('');
    try {
      const coordinates = await locate();
      setValue((current) => ({ ...current, coordinates, demoLocation: false }));
    } catch (error) {
      setLocationNote(error instanceof Error ? error.message : '定位未取得，请填写地点。');
    } finally { setLocating(false); }
  }, [setValue]);

  useEffect(() => {
    if (mode !== 'real' || amend) return;
    const initialFix = setTimeout(() => { void getLocation(); }, 0);
    return () => clearTimeout(initialFix);
  }, [mode, amend, getLocation]);

  const sample = ending ? 'end' : 'start';
  const coordinates = value.coordinates;
  const pointLabel = ending ? '到达' : '出发';
  return <>
    <Panel title={pointLabel + '取证'} note={`${localDay(new Date(value.at))} · ${clock(value.at)}`}>
      <AttachmentInput title={pointLabel + '仪表盘照片'} hint="请拍清累计里程" file={value.photo}
        sample={mode === 'demo' ? sample : undefined}
        setFile={(photo) => setValue((current) => ({ ...current, photo, deferred: false }))} />
      {!value.photo ? <Toggle label="照片稍后补录" value={value.deferred} onChange={(deferred) => setValue((current) => ({ ...current, deferred }))} /> : null}
      <Field label="仪表读数（选填）" placeholder="拍了照片即可保存" keyboardType="decimal-pad" value={value.reading}
        onChangeText={(reading) => setValue((current) => ({ ...current, reading }))} />
    </Panel>
    <Panel title={pointLabel + '地点'}>
      <View style={common.row}>
        <Button kind="secondary" icon="locate-outline" label="获取设备定位" onPress={() => { void getLocation(); }} busy={locating} />
        {mode === 'demo' ? <Button kind="secondary" icon="flask-outline" label="使用示例定位"
          onPress={() => {
            setLocationNote('');
            setValue((current) => ({ ...current, demoLocation: true, coordinates: undefined, place: ending ? '大丰 · 客户园区' : '盐城 · 总部办公楼' }));
          }} /> : null}
      </View>
      <Message text={locationNote} />
      {coordinates ? <Text style={common.note}>{coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)} · {coordinates.accuracy == null ? '精度未知' : `约 ${Math.round(coordinates.accuracy)} 米`}</Text> : null}
      {value.demoLocation ? <Badge>演示定位</Badge> : null}
      <Field label={coordinates ? '地点名称（选填）' : '手填地点'} placeholder={coordinates ? '例如 客户园区' : '未获取定位时可填写地点'}
        maxLength={100} value={value.place} onChangeText={(place) => setValue((current) => ({ ...current, place, demoLocation: false }))} />
      <Field label="取证备注（选填）" placeholder="例如 地库无法定位，稍后补照片" maxLength={200} value={value.note}
        onChangeText={(note) => setValue((current) => ({ ...current, note }))} />
    </Panel>
  </>;
}

export function StartForm() {
  const { data, change } = useData();
  const action = useAction();
  const [vehicleId, setVehicle] = useState(data.vehicles[0]?.id || '');
  const [purpose, setPurpose] = useState('');
  const [ding, setDing] = useState('');
  const [point, setPoint] = useState(() => pointDraft());
  const current = data.trips.find((trip) => !trip.end);
  if (current) return <Panel><Empty icon="navigate-outline" title="已有进行中的行程" action={<Button label="查看当前行程" onPress={() => router.replace(tripRoute(current.id))} />} /></Panel>;
  if (!data.vehicles.length) return <Panel><Empty icon="car-outline" title="请先建立车辆档案" action={<Button label="新增车辆" onPress={() => router.push('/vehicles/new')} />} /></Panel>;

  const save = () => action.run(async () => {
    if (!vehicleId) throw new Error('请选择本次车辆。');
    if (!purpose.trim()) throw new Error('请填写用车事由。');
    const trip: Trip = { id: id('T'), vehicleId, purpose: purpose.trim(), ding: ding.trim(),
      start: savePoint(point, false), expenses: [], noExpense: false };
    await change((dataset) => {
      if (dataset.trips.some((existing) => !existing.end)) throw new Error('请先结束进行中的行程。');
      return { ...dataset, trips: [trip, ...dataset.trips] };
    });
    router.replace(tripRoute(trip.id));
  });
  return <View style={common.stack}>
    <Heading title="开始用车" note="停车后拍摄出发仪表盘，读数可稍后补录。" back={() => router.navigate('/')} />
    <Panel title="本次用车">
      <Choices options={data.vehicles.map((vehicle) => ({ value: vehicle.id, label: vehicle.plate }))}
        value={vehicleId} onChange={setVehicle} />
      <Field label="用车事由" placeholder="例如 客户现场设备巡检" maxLength={100} value={purpose} onChangeText={setPurpose} />
      <Field label="钉钉申请编号或链接（选填）" value={ding} maxLength={500} onChangeText={setDing} placeholder="可在行程结束后补填" autoCapitalize="none" />
    </Panel>
    <PointFields value={point} setValue={setPoint} ending={false} amend={false} />
    <Message text={action.error} />
    <Button label="保存出发记录" icon="navigate-outline" busy={action.busy} onPress={save} />
  </View>;
}

export function PointForm({ trip, ending }: { trip: Trip; ending: boolean }) {
  const { change } = useData();
  const action = useAction();
  const original = ending ? trip.end : trip.start;
  const [point, setPoint] = useState(() => pointDraft(original));
  const amend = !!original;
  const back = () => router.replace(tripRoute(trip.id));
  const save = () => action.run(async () => {
    const checkpoint = savePoint(point, amend);
    await change((dataset) => ({
      ...dataset, trips: dataset.trips.map((row) => row.id === trip.id ?
        { ...row, [ending ? 'end' : 'start']: checkpoint } : row),
    }));
    back();
  });
  return <View style={common.stack}>
    <Heading title={amend ? (ending ? '补录到达信息' : '补录出发信息') : '结束用车'} note={trip.purpose} back={back} />
    <PointFields value={point} setValue={setPoint} ending={ending} amend={amend} />
    <Message text={action.error} />
    <Button label={amend ? '保存补录' : '保存到达记录'} icon="checkmark" busy={action.busy} onPress={save} />
  </View>;
}

export function TripInfoForm({ trip }: { trip: Trip }) {
  const { change } = useData();
  const action = useAction();
  const [purpose, setPurpose] = useState(trip.purpose);
  const [ding, setDing] = useState(trip.ding);
  const back = () => router.replace(tripRoute(trip.id));
  const save = () => action.run(async () => {
    if (!purpose.trim()) throw new Error('请填写用车事由。');
    await change((data) => ({ ...data, trips: data.trips.map((row) => row.id === trip.id ?
      { ...row, purpose: purpose.trim(), ding: ding.trim() } : row) }));
    back();
  });
  return <View style={common.stack}>
    <Heading title="用车信息" back={back} />
    <Panel>
      <Field label="用车事由" value={purpose} maxLength={100} onChangeText={setPurpose} />
      <Field label="钉钉申请编号或链接（选填）" value={ding} maxLength={500} onChangeText={setDing} autoCapitalize="none" />
    </Panel>
    <Message text={action.error} />
    <Button label="保存用车信息" icon="checkmark" busy={action.busy} onPress={save} />
  </View>;
}

export function ExpenseForm({ trip, original }: { trip: Trip; original?: Expense }) {
  const { mode, change } = useData();
  const action = useAction();
  const [type, setType] = useState<FeeType>(original?.type || 'etc');
  const [amount, setAmount] = useState(original?.cents == null ? '' : (original.cents / 100).toFixed(2));
  const [day, setDay] = useState(original?.day || localDay(new Date(trip.start.at)));
  const [reference, setReference] = useState(original?.reference || '');
  const [note, setNote] = useState(original?.note || '');
  const [files, setFiles] = useState(original?.files || []);
  const [pending, setPending] = useState(original?.pending ?? false);
  const back = () => router.replace(tripRoute(trip.id));

  const save = () => action.run(async () => {
    if (!validDay(day)) throw new Error('请按 YYYY-MM-DD 填写有效的交易日期。');
    const cents = expenseCents(amount);
    if ((amount.trim() && cents === null) || (!pending && cents === null)) throw new Error('请填写实付金额，最多保留两位小数。');
    if (!pending && !files.length) throw new Error('请添加付款凭证、发票或 ETC 消费明细，也可标记凭证稍后补录。');
    const expense: Expense = { id: original?.id ?? id('F'), type, cents, day, reference: reference.trim(), note: note.trim(), files, pending };
    await change((data) => {
      if (expense.reference && data.trips.some((row) => row.vehicleId === trip.vehicleId
        && row.expenses.some((item) => item.id !== expense.id && item.type === type
          && item.reference.toLowerCase() === expense.reference.toLowerCase()))) {
        throw new Error('该车辆已有相同类型的交易编号，请检查是否重复登记。');
      }
      return { ...data, trips: data.trips.map((row) => row.id === trip.id ? {
        ...row, noExpense: false, expenses: original ?
          row.expenses.map((item) => item.id === expense.id ? expense : item) : [...row.expenses, expense],
      } : row) };
    });
    back();
  });

  return <View style={common.stack}>
    <Heading title={original ? '补录费用凭证' : '补录费用'} note={trip.purpose} back={back} />
    <Panel title="费用信息">
      <Choices options={Object.entries(feeTypes).map(([value, label]) => ({ value, label }))} value={type}
        onChange={(value) => setType(value as FeeType)} />
      <Field label="实付金额（元）" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={pending ? '账单未到时可留空' : '0.00'} />
      <Field label="交易日期" value={day} onChangeText={setDay} placeholder="YYYY-MM-DD" maxLength={10} />
      <Field label="交易编号（选填）" value={reference} onChangeText={setReference} maxLength={80} />
      <Field label="费用说明（选填）" value={note} onChangeText={setNote} placeholder={type === 'etc' ? '例如 盐城东至大丰' : '例如 客户园区停车'} maxLength={200} />
    </Panel>
    <Panel title="费用凭证" note={type === 'etc' ? '可使用 ETC 消费记录，出账后再补。' : '可附付款截图或发票。'}>
      {files.map((file, index) => <View key={index} style={{ gap: 4 }}>
        <AttachmentInput title={`凭证 ${index + 1}`} hint="图片或 PDF" file={file} pdf
          sample={mode === 'demo' ? type : undefined}
          setFile={(next) => setFiles((items) => items.map((item, i) => index === i ? next : item))} />
        <View style={{ alignItems: 'flex-end' }}><Button label={`移除凭证 ${index + 1}`} compact kind="quiet"
          onPress={() => setFiles((items) => items.filter((_, i) => i !== index))} /></View>
      </View>)}
      {files.length < 6 ? <AttachmentInput title={files.length ? '另一份凭证' : '费用凭证'} hint="图片或 PDF" pdf
        sample={mode === 'demo' ? type : undefined} setFile={(file) => { setFiles((items) => [...items, file]); setPending(false); }} /> : null}
      <Toggle label={type === 'etc' ? 'ETC 待出账或凭证稍后补录' : '凭证稍后补录'} value={pending} onChange={setPending} />
    </Panel>
    <Message text={action.error} />
    <Button label="保存费用" icon="checkmark" busy={action.busy} onPress={save} />
  </View>;
}

export function pointSummary(point: Checkpoint) {
  return point.place || (point.coordinates ?
    `${point.coordinates.latitude.toFixed(4)}, ${point.coordinates.longitude.toFixed(4)}` : locationStatus(point));
}
