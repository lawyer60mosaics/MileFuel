import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File as DeviceFile, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { toByteArray } from 'base64-js';
import { Platform } from 'react-native';
import { demoImages } from './demoImages';
import { AppData, Attachment, id, initialData } from './model';

const isWeb = Platform.OS === 'web';
const stateKey = 'milefuel-state-v1';

export async function readState(): Promise<AppData> {
  const json = isWeb ? globalThis.localStorage.getItem(stateKey) : await AsyncStorage.getItem(stateKey);
  return json ? JSON.parse(json) as AppData : initialData(isWeb);
}

export async function writeState(state: AppData) {
  const json = JSON.stringify(state);
  if (isWeb) globalThis.localStorage.setItem(stateKey, json);
  else await AsyncStorage.setItem(stateKey, json);
}

function fileDirectory() {
  const directory = new Directory(Paths.document, 'milefuel-evidence');
  directory.create({ idempotent: true, intermediates: true });
  return directory;
}

function deviceFile(attachment: Attachment) {
  return new DeviceFile(fileDirectory(), attachment.id + '-' + attachment.name);
}

function withAttachments<T>(mode: IDBTransactionMode, task: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open('milefuel-media-v1', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('attachments');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const database = open.result;
      const transaction = database.transaction('attachments', mode);
      const request = task(transaction.objectStore('attachments'));
      transaction.oncomplete = () => { database.close(); resolve(request.result); };
      transaction.onabort = () => { database.close(); reject(transaction.error); };
    };
  });
}

function inferredMime(name: string) {
  const extension = name.split('.').pop()?.toLowerCase();
  const formats: Record<string, string> = {
    pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
    webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', gif: 'image/gif',
  };
  return extension ? formats[extension] : undefined;
}

export function attachmentInfo(name: string, mime: string | undefined, acceptsPdf: boolean) {
  const type = !mime || mime === 'application/octet-stream' ? inferredMime(name) : mime;
  if (!type || (!type.startsWith('image/') && !(acceptsPdf && type === 'application/pdf'))) {
    throw new Error(acceptsPdf ? '请选择图片或 PDF 文件。' : '请选择图片文件。');
  }
  const defaultExt = type === 'application/pdf' ? 'pdf' : type === 'image/png' ? 'png' : 'jpg';
  const safeName = (name || '附件.' + defaultExt).replace(/[\\/:*?"<>|\x00-\x1F]/g, '_').slice(-100);
  return { id: id('A'), name: safeName, mime: type };
}

export async function saveWebFile(file: globalThis.File, acceptsPdf: boolean) {
  const attachment = attachmentInfo(file.name, file.type, acceptsPdf);
  if (file.size > 15 * 1024 * 1024) throw new Error('单个附件请小于 15 MB。');
  await withAttachments('readwrite', (store) => store.put(file, attachment.id));
  return attachment;
}

export async function saveDeviceFile(uri: string, name: string, mime: string | undefined, acceptsPdf: boolean) {
  const attachment = attachmentInfo(name, mime, acceptsPdf);
  const source = new DeviceFile(uri);
  if (source.size > 15 * 1024 * 1024) throw new Error('单个附件请小于 15 MB。');
  await source.copy(deviceFile(attachment));
  return attachment;
}

function demoImage(attachment: Attachment) {
  if (!attachment.id.startsWith('demo-')) return undefined;
  return demoImages[attachment.id.slice(5)] || demoImages.invoice;
}

export async function attachmentBytes(attachment: Attachment) {
  const demo = demoImage(attachment);
  if (demo) return toByteArray(demo);
  if (!isWeb) return deviceFile(attachment).bytes();
  const blob: Blob | undefined = await withAttachments('readonly', (store) => store.get(attachment.id));
  if (!blob) throw new Error('找不到附件 ' + attachment.name);
  return new Uint8Array(await blob.arrayBuffer());
}

export async function attachmentUrl(attachment: Attachment) {
  const demo = demoImage(attachment);
  if (demo) return 'data:image/png;base64,' + demo;
  if (!isWeb) return deviceFile(attachment).uri;
  const blob: Blob | undefined = await withAttachments('readonly', (store) => store.get(attachment.id));
  if (!blob) throw new Error('找不到附件 ' + attachment.name);
  return URL.createObjectURL(blob);
}

export function releaseUrl(url: string) {
  if (isWeb && url.startsWith('blob:')) URL.revokeObjectURL(url);
}

export async function shareFile(filename: string, bytes: Uint8Array, mime: string) {
  if (isWeb) {
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return;
  }
  if (!await Sharing.isAvailableAsync()) throw new Error('本设备无法打开分享菜单。');
  const folder = new Directory(Paths.cache, 'milefuel-exports');
  folder.create({ idempotent: true, intermediates: true });
  const file = new DeviceFile(folder, filename);
  await file.write(bytes);
  await Sharing.shareAsync(file.uri, {
    mimeType: mime,
    UTI: mime === 'application/zip' ? 'public.zip-archive' : undefined,
    dialogTitle: '导出用车材料',
  });
}
