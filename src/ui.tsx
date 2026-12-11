import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Slot, usePathname } from 'expo-router';
import { ComponentProps, ReactNode, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, TextInputProps, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Attachment, exampleFile } from './model';
import { pickFile } from './media';
import { useAction, useData } from './state';
import { attachmentBytes, attachmentUrl, releaseUrl, shareFile } from './storage';

export const colors = {
  ink: '#162743', muted: '#5C6B81', soft: '#697D97', blue: '#2255D8', deep: '#142D67',
  bluetint: '#EAF0FF', border: '#E3EAF4', surface: '#FFFFFF', canvas: '#F3F6FC',
  green: '#167159', greentint: '#E7F6EF', orange: '#945000', orangetint: '#FFF0D9',
  red: '#A22A35', redtint: '#FFF0F2', mint: '#8FECDD',
};

type IconName = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, size = 20, color = colors.muted }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export function Button({ label, icon, onPress, kind = 'primary', busy, disabled, compact }: {
  label: string; icon?: IconName; onPress: () => void; kind?: 'primary' | 'secondary' | 'quiet' | 'white';
  busy?: boolean; disabled?: boolean; compact?: boolean;
}) {
  const positive = kind === 'primary';
  const tone = positive ? '#FFFFFF' : colors.blue;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled || busy}
    style={({ pressed }) => [s.button, kind === 'primary' && s.primary, kind === 'secondary' && s.secondary,
      kind === 'white' && s.white, kind === 'quiet' && s.quiet, compact && s.compact, (disabled || busy || pressed) && { opacity: disabled ? .46 : .78 }]}>
    {busy ? <ActivityIndicator color={tone} size="small" /> : icon ? <Icon name={icon} color={tone} size={compact ? 15 : 18} /> : null}
    <Text style={[s.buttonText, { color: tone }]}>{label}</Text>
  </Pressable>;
}

export function IconBox({ name, color = 'blue' }: { name: IconName; color?: 'blue' | 'green' | 'orange' }) {
  const tone = color === 'green' ? [colors.greentint, colors.green] : color === 'orange' ? [colors.orangetint, colors.orange] : [colors.bluetint, colors.blue];
  return <View style={[s.iconBox, { backgroundColor: tone[0] }]}><Icon name={name} size={20} color={tone[1]} /></View>;
}

export function Badge({ children, tone = 'blue' }: { children: string; tone?: 'blue' | 'green' | 'orange' | 'gray' }) {
  const palette = {
    blue: [colors.bluetint, colors.blue], green: [colors.greentint, colors.green],
    orange: [colors.orangetint, colors.orange], gray: [colors.canvas, colors.muted],
  };
  return <View style={[s.badge, { backgroundColor: palette[tone][0] }]}><Text style={[s.badgeText, { color: palette[tone][1] }]}>{children}</Text></View>;
}

export function Panel({ children, title, note }: { children: ReactNode; title?: string; note?: string }) {
  return <View style={s.panel}>
    {title ? <View style={s.panelHeading}><Text style={s.h2}>{title}</Text>{note ? <Text style={s.note}>{note}</Text> : null}</View> : null}
    {children}
  </View>;
}

export function Message({ text, success }: { text?: string; success?: boolean }) {
  if (!text) return null;
  return <View style={[s.message, { backgroundColor: success ? colors.greentint : colors.redtint }]}>
    <Icon name={success ? 'checkmark-circle-outline' : 'alert-circle-outline'} color={success ? colors.green : colors.red} size={18} />
    <Text accessibilityRole="alert" style={[s.messageText, { color: success ? colors.green : colors.red }]}>{text}</Text>
  </View>;
}

export function Heading({ title, note, action, back }: {
  title: string; note?: string; action?: ReactNode; back?: () => void;
}) {
  return <View style={s.heading}>
    {back ? <View style={s.back}><Button compact kind="quiet" icon="arrow-back" label="返回" onPress={back} /></View> : null}
    <View style={s.headingRow}>
      <View style={s.headingContent}>
        <Text accessibilityRole="header" style={s.h1}>{title}</Text>
        {note ? <Text style={s.subtitle}>{note}</Text> : null}
      </View>
      {action}
    </View>
  </View>;
}

export function Field({ label, hint, ...input }: TextInputProps & { label: string; hint?: string }) {
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.soft}
      style={[s.input, input.multiline && { minHeight: 75, textAlignVertical: 'top' }]} {...input} />
    {hint ? <Text style={s.note}>{hint}</Text> : null}
  </View>;
}

export function Choices({ options, value, onChange }: {
  options: { value: string; label: string }[]; value: string; onChange: (value: string) => void;
}) {
  return <View style={s.choices}>{options.map((option) =>
    <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={option.label}
      accessibilityState={{ selected: value === option.value }} onPress={() => onChange(option.value)}
      style={[s.choice, value === option.value && s.selected]}>
      <Text style={[s.choiceText, value === option.value && { color: colors.blue }]}>{option.label}</Text>
    </Pressable>,
  )}</View>;
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return <Pressable onPress={() => onChange(!value)} accessibilityLabel={label} accessibilityRole="checkbox"
    accessibilityState={{ checked: value }} aria-checked={value} style={s.toggle}>
    <View style={[s.check, value && s.checked]}>{value ? <Icon name="checkmark" color="#FFFFFF" size={15} /> : null}</View>
    <Text style={s.label}>{label}</Text>
  </Pressable>;
}

export function Empty({ icon, title, note, action }: { icon: IconName; title: string; note?: string; action?: ReactNode }) {
  return <View style={s.empty}>
    <IconBox name={icon} /><Text style={s.h2}>{title}</Text>
    {note ? <Text style={[s.note, { textAlign: 'center' }]}>{note}</Text> : null}
    {action}
  </View>;
}

export function MediaPreview({ file, close }: { file?: Attachment; close: () => void }) {
  const [url, setUrl] = useState('');
  const action = useAction();
  useEffect(() => {
    if (!file || !file.mime.startsWith('image/')) return;
    let active = true;
    let owned = '';
    attachmentUrl(file).then((uri) => {
      if (active) { owned = uri; setUrl(uri); }
      else releaseUrl(uri);
    }).catch(() => { if (active) setUrl('unavailable'); });
    return () => { active = false; releaseUrl(owned); };
  }, [file]);
  if (!file) return null;
  return <Modal visible transparent animationType="fade" onRequestClose={close}>
    <View style={s.overlay}><View style={s.dialog}>
      <Text numberOfLines={2} style={s.h2}>{file.name}</Text>
      {url && url !== 'unavailable' ? <Image source={{ uri: url }} accessibilityLabel={file.name} resizeMode="contain"
        style={{ width: '100%', height: 200, backgroundColor: colors.canvas, borderRadius: 10 }} /> : null}
      {url === 'unavailable' ? <Text style={s.note}>无法预览此图片。</Text> : null}
      <Message text={action.error} />
      <View style={s.choices}>
        <Button kind="secondary" label="关闭" onPress={close} />
        <Button label={Platform.OS === 'web' ? '下载附件' : '分享附件'} icon="share-outline" busy={action.busy}
          onPress={() => action.run(async () => shareFile(file.name, await attachmentBytes(file), file.mime))} />
      </View>
    </View></View>
  </Modal>;
}

export function AttachmentInput({ title, hint, file, setFile, pdf, sample }: {
  title: string; hint: string; file?: Attachment; setFile: (file: Attachment) => void; pdf?: boolean; sample?: string;
}) {
  const action = useAction();
  const [menu, setMenu] = useState(false);
  const [preview, setPreview] = useState(false);
  const waitingSource = useRef<'camera' | 'photos' | 'files' | null>(null);

  function load(source: 'camera' | 'photos' | 'files') {
    void action.run(async () => {
      const result = await pickFile(source, source === 'files' && !!pdf);
      if (result) setFile(result);
    });
  }
  function choose(source: 'camera' | 'photos' | 'files') {
    setMenu(false);
    if (Platform.OS === 'ios') waitingSource.current = source;
    else load(source);
  }
  function dismiss() {
    if (waitingSource.current) {
      const source = waitingSource.current;
      waitingSource.current = null;
      load(source);
    }
  }
  return <View style={s.fileGroup}>
    <View style={s.fileRow}>
      <IconBox name={pdf ? 'document-outline' : 'camera-outline'} color={file ? 'green' : 'blue'} />
      <Pressable disabled={!file} onPress={() => setPreview(true)} accessibilityRole={file ? 'button' : undefined} style={s.fileText}>
        <Text style={s.label}>{title}</Text><Text numberOfLines={1} style={s.note}>{file?.name || hint}</Text>
      </Pressable>
      <Button compact kind="secondary" label={(file ? '更换' : '添加') + title} busy={action.busy} onPress={() => setMenu(true)} />
    </View>
    <Message text={action.error} />
    {preview ? <MediaPreview file={file} close={() => setPreview(false)} /> : null}
    {menu || Platform.OS === 'ios' ? <Modal visible={menu} transparent animationType="fade" onDismiss={dismiss} onRequestClose={() => setMenu(false)}>
      <View style={s.overlay}><View style={s.dialog}>
        <Text style={s.h2}>{title}</Text>
        {Platform.OS === 'web' ? <Button label="选择本机文件" icon="folder-open-outline" onPress={() => choose(pdf ? 'files' : 'photos')} /> : <>
          <Button label="拍照" icon="camera-outline" onPress={() => choose('camera')} />
          <Button label="从相册选择" icon="images-outline" kind="secondary" onPress={() => choose('photos')} />
          {pdf ? <Button label="从文件选择" icon="folder-open-outline" kind="secondary" onPress={() => choose('files')} /> : null}
        </>}
        {sample ? <Button label="使用示例附件" icon="flask-outline" kind="secondary" onPress={() => { setFile(exampleFile(sample)); setMenu(false); action.setError(''); }} /> : null}
        <Button label="取消" kind="quiet" onPress={() => setMenu(false)} />
      </View></View>
    </Modal> : null}
  </View>;
}

const tabs = [
  { path: '/', label: '用车首页', short: '用车', icon: 'speedometer-outline' },
  { path: '/vehicles', label: '车辆档案', short: '车辆', icon: 'car-sport-outline' },
  { path: '/reports', label: '汇总导出', short: '汇总', icon: 'file-tray-full-outline' },
] as const;

function Brand() {
  return <View style={s.brand}>
    <View style={s.brandIcon}><Icon name="navigate" color="#FFFFFF" size={22} /></View>
    <View><Text style={s.wordmark}>MileFuel</Text><Text style={s.brandSub}>公务用车</Text></View>
  </View>;
}

export function Shell() {
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 950;
  const { ready, error, mode, switchMode } = useData();
  const modeAction = useAction();

  const nav = (mobile: boolean) => tabs.map((tab) => {
    const selected = tab.path === '/' ? !pathname.startsWith('/vehicles') && !pathname.startsWith('/reports') : pathname.startsWith(tab.path);
    return <Pressable key={tab.path} onPress={() => router.navigate(tab.path)} accessibilityRole="tab"
      accessibilityLabel={tab.label} accessibilityState={{ selected }} style={[mobile ? s.mobileTab : s.navItem, selected && (mobile ? s.mobileSelected : s.navSelected)]}>
      <Icon name={tab.icon} color={selected ? colors.blue : colors.muted} size={mobile ? 23 : 20} />
      <Text style={[mobile ? s.mobileTabLabel : s.navLabel, selected && { color: colors.blue }]}>{mobile ? tab.short : tab.label}</Text>
    </Pressable>;
  });

  const toggleMode = () => modeAction.run(async () => { await switchMode(); router.replace('/'); });
  const modeControl = <Button kind="secondary" compact busy={modeAction.busy}
    icon={mode === 'demo' ? 'flask-outline' : 'phone-portrait-outline'}
    label={mode === 'demo' ? '演示模式' : '实录模式'} onPress={toggleMode} />;

  return <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={s.base}>
    <KeyboardAvoidingView style={s.base} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.shell}>
        {desktop ? <View style={s.sidebar}>
          <Brand />
          <View style={s.nav} accessibilityRole="tablist">{nav(false)}</View>
          <View style={s.sidebarBottom}>
            {modeControl}
            <Text style={s.note}>{mode === 'demo' ? '示例资料与实录分开保存' : '记录保存在当前设备'}</Text>
          </View>
        </View> : null}
        <View style={s.main}>
          {desktop ? <View style={s.topbar}>
            <View style={s.topbarContent}>
              <Text style={s.topbarTitle}>私车公用补贴</Text>
              <View style={s.local}><Icon name="lock-closed-outline" size={14} /><Text style={s.note}>本机存储</Text></View>
            </View>
          </View> : <View style={s.mobileHeader}><Brand />{modeControl}</View>}
          <ScrollView key={pathname} style={s.scroll} keyboardShouldPersistTaps="handled"
            contentContainerStyle={[s.scrollContent, desktop && s.desktopContent]}>
            <Message text={modeAction.error || error} />
            {ready ? <Slot key={mode} /> : !error ? <ActivityIndicator color={colors.blue} style={{ marginTop: 48 }} /> : null}
          </ScrollView>
          {desktop ? null : <View style={s.mobileNav} accessibilityRole="tablist">{nav(true)}</View>}
        </View>
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export const common = StyleSheet.create({
  stack: { gap: 18, paddingBottom: 16 },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  note: { fontSize: 13, lineHeight: 20, color: colors.muted },
  h2: { color: colors.ink, fontSize: 19, fontWeight: '700' },
  h3: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  rule: { height: 1, backgroundColor: colors.border },
});

const s = StyleSheet.create({
  base: { flex: 1, backgroundColor: colors.canvas },
  shell: { flex: 1, flexDirection: 'row' },
  sidebar: { width: 212, backgroundColor: '#FFFFFF', padding: 23, borderRightWidth: 1, borderColor: colors.border },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 43 },
  brandIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue },
  wordmark: { color: colors.ink, fontSize: 21, letterSpacing: -.6, fontWeight: '800', lineHeight: 23 },
  brandSub: { color: colors.muted, fontSize: 11, lineHeight: 14, letterSpacing: .7 },
  nav: { flex: 1, gap: 6, marginTop: 48 },
  navItem: { minHeight: 45, alignItems: 'center', flexDirection: 'row', paddingHorizontal: 12, gap: 11, borderRadius: 10 },
  navSelected: { backgroundColor: colors.bluetint },
  navLabel: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  sidebarBottom: { gap: 10, alignItems: 'flex-start' },
  main: { flex: 1, minWidth: 0 },
  topbar: { height: 68, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: colors.border, paddingHorizontal: 36, justifyContent: 'center' },
  topbarContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: 1080, alignSelf: 'center' },
  topbarTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  local: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mobileHeader: { paddingHorizontal: 20, paddingVertical: 9, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'space-between', flexDirection: 'row' },
  scroll: { flex: 1 },
  scrollContent: { width: '100%', maxWidth: 1148, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 22, paddingBottom: 18 },
  desktopContent: { paddingHorizontal: 34, paddingTop: 32 },
  mobileNav: { flexDirection: 'row', paddingTop: 6, paddingBottom: 7, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderColor: colors.border },
  mobileTab: { flex: 1, minHeight: 45, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 10, marginHorizontal: 12 },
  mobileSelected: { backgroundColor: '#EFF4FF' },
  mobileTabLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  heading: { gap: 5 }, headingRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headingContent: { minWidth: 150, flex: 1, gap: 6 }, back: { alignSelf: 'flex-start', marginLeft: -10 },
  h1: { color: colors.ink, fontSize: 33, lineHeight: 42, letterSpacing: -.9, fontWeight: '800' },
  h2: common.h2,
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  note: common.note,
  label: { color: colors.ink, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  field: { gap: 7, flexShrink: 1 },
  input: { borderRadius: 11, borderWidth: 1, borderColor: '#D7E1EF', color: colors.ink, backgroundColor: '#FCFDFF', minHeight: 46, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15 },
  panel: { gap: 15, padding: 17, borderRadius: 17, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  panelHeading: { gap: 4 },
  button: { minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7, paddingHorizontal: 13, paddingVertical: 9 },
  buttonText: { fontWeight: '700', fontSize: 13, lineHeight: 19, flexShrink: 1 },
  primary: { backgroundColor: colors.blue }, secondary: { backgroundColor: colors.bluetint, borderWidth: 1, borderColor: '#DFE8FC' },
  white: { backgroundColor: '#FFFFFF' }, quiet: { backgroundColor: 'transparent' }, compact: { minHeight: 35, paddingHorizontal: 9, paddingVertical: 6 },
  iconBox: { width: 42, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  badge: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: '700', lineHeight: 15 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  choice: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.canvas },
  selected: { backgroundColor: colors.bluetint, borderColor: '#9AB4F7' },
  choiceText: { color: colors.muted, fontWeight: '600', fontSize: 13 },
  toggle: { minHeight: 35, flexDirection: 'row', alignItems: 'center', gap: 9 },
  check: { height: 21, width: 21, borderRadius: 6, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#AABBD5', justifyContent: 'center', alignItems: 'center' },
  checked: { backgroundColor: colors.blue, borderColor: colors.blue },
  empty: { paddingVertical: 23, paddingHorizontal: 10, gap: 9, alignItems: 'center' },
  fileGroup: { gap: 6 },
  fileRow: { gap: 9, flexDirection: 'row', alignItems: 'center', borderColor: colors.border, borderWidth: 1, padding: 9, borderRadius: 12 },
  fileText: { flex: 1, minWidth: 0, gap: 2 },
  message: { borderRadius: 10, paddingHorizontal: 11, paddingVertical: 9, gap: 7, flexDirection: 'row', alignItems: 'center' },
  messageText: { fontSize: 13, lineHeight: 20, flex: 1 },
  overlay: { flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15, 31, 67, 0.55)' },
  dialog: { width: '100%', maxWidth: 430, gap: 13, padding: 20, backgroundColor: '#FFFFFF', borderRadius: 18 },
});
