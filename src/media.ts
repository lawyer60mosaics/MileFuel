import * as Documents from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { Coordinates } from './model';
import { saveDeviceFile, saveWebFile } from './storage';

export async function pickFile(source: 'camera' | 'photos' | 'files', acceptsPdf: boolean) {
  if (Platform.OS === 'web') {
    const file = await new Promise<globalThis.File | undefined>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = acceptsPdf ? 'image/*,application/pdf' : 'image/*';
      if (source === 'camera') input.capture = 'environment';
      input.onchange = () => { resolve(input.files?.[0]); input.remove(); };
      input.addEventListener('cancel', () => { resolve(undefined); input.remove(); }, { once: true });
      input.hidden = true;
      document.body.append(input);
      input.click();
    });
    return file ? saveWebFile(file, acceptsPdf) : undefined;
  }
  if (source === 'files') {
    const result = await Documents.getDocumentAsync({ type: acceptsPdf ? ['image/*', 'application/pdf'] : 'image/*', copyToCacheDirectory: true });
    const asset = result.assets?.[0];
    return asset ? saveDeviceFile(asset.uri, asset.name, asset.mimeType, acceptsPdf) : undefined;
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.82 };
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('请在 iPhone 设置中授权相机，或从相册补传照片。');
  }
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.assets?.[0];
  const name = asset?.fileName || asset?.uri.split('/').pop() || '照片.jpg';
  return asset ? saveDeviceFile(asset.uri, name, asset.mimeType, acceptsPdf) : undefined;
}

export async function locate(): Promise<Coordinates> {
  if (Platform.OS === 'web') {
    if (!navigator.geolocation) throw new Error('当前浏览器无法定位，请手填地点。');
    return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, at: new Date(timestamp).toISOString() }),
      () => reject(new Error('暂未取得定位，可以重试或手填地点。')),
      { timeout: 6000, maximumAge: 0, enableHighAccuracy: true },
    ));
  }
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('定位权限未开启，可以手填地点。');
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('定位超时，可以重试或手填地点。')), 8000); }),
    ]);
    const { latitude, longitude, accuracy } = result.coords;
    return { latitude, longitude, accuracy, at: new Date(result.timestamp).toISOString() };
  } finally {
    clearTimeout(timeout);
  }
}
