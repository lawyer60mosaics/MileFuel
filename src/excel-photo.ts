import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { imageSize } from 'image-size';
import { Platform } from 'react-native';
import { Attachment } from './model';
import { attachmentUrl, releaseUrl } from './storage';

export type ExcelPhoto = {
  bytes: Uint8Array;
  format: 'jpg' | 'png';
  width: number;
  height: number;
};

function originalPhoto(bytes: Uint8Array): ExcelPhoto | undefined {
  try {
    const { type, width, height, orientation } = imageSize(bytes);
    if ((type === 'jpg' || type === 'png') && width > 0 && height > 0 && (orientation ?? 1) === 1) {
      return { bytes, format: type, width, height };
    }
  } catch {
    // Give the platform's image decoder a chance to read the attachment.
  }
  return undefined;
}

export async function photoForExcel(attachment: Attachment, bytes: Uint8Array): Promise<ExcelPhoto | undefined> {
  const original = originalPhoto(bytes);
  if (original) return original;

  const source = await attachmentUrl(attachment);
  try {
    const image = await ImageManipulator.manipulate(source).renderAsync();
    const converted = await image.saveAsync({ format: SaveFormat.JPEG, compress: 1 });
    if (Platform.OS === 'web') {
      try {
        const file = await fetch(converted.uri);
        return originalPhoto(new Uint8Array(await file.arrayBuffer()));
      } finally {
        releaseUrl(converted.uri);
      }
    }

    const file = new File(converted.uri);
    try {
      return originalPhoto(await file.bytes());
    } finally {
      try {
        await file.delete();
      } catch {
        // The converted file is in the system cache.
      }
    }
  } catch {
    return undefined;
  } finally {
    releaseUrl(source);
  }
}
