import { PermissionsAndroid, Platform } from 'react-native';
import * as RNFS from '@dr.pogodin/react-native-fs';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';

import MediaDownloader from '../specs/NativeMediaDownloader';
import type { FetchResult, MediaItem } from './api';

// Android 10+ lets DownloadManager write to the public folders without any
// permission. The app never reads the gallery.
const SCOPED_STORAGE_API = 29;

export async function ensureGalleryPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true; // iOS asks on first save (Info.plist)
  if (Number(Platform.Version) >= SCOPED_STORAGE_API) return true;

  const status = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
  );
  return status === PermissionsAndroid.RESULTS.GRANTED;
}

export type Progress = {
  done: number; // files finished
  total: number;
  fraction: number; // 0..1 over all files, counting partial ones
};

type OnProgress = (progress: Progress) => void;

const POLL_MS = 500;

const extension = (item: MediaItem) => (item.type === 'video' ? 'mp4' : 'jpg');

// Each file weighs the same: the sizes are only known as each download starts.
function report(fractions: number[], onProgress?: OnProgress) {
  const total = fractions.length;
  onProgress?.({
    done: fractions.filter(f => f === 1).length,
    total,
    fraction: fractions.reduce((sum, f) => sum + f, 0) / total,
  });
}

export function saveToGallery(
  result: FetchResult,
  onProgress?: OnProgress,
): Promise<number> {
  return Platform.OS === 'android'
    ? saveInBackground(result, onProgress)
    : saveInApp(result, onProgress);
}

// Android: hands every file to the system at once, so the whole carousel
// finishes even if the app is closed, then just watches the progress.
// CDN URLs often have no file extension, so the name is built from the
// media type — the gallery needs the extension to recognize the file.
async function saveInBackground(
  result: FetchResult,
  onProgress?: OnProgress,
): Promise<number> {
  const downloader = MediaDownloader!;
  const stamp = Date.now(); // downloading a post again must not reuse names
  const ids: number[] = [];
  for (const [i, item] of result.items.entries()) {
    ids.push(
      await downloader.enqueue(
        item.downloadUrl,
        `${result.id}_${i + 1}_${stamp}.${extension(item)}`,
        item.type === 'video' ? 'video/mp4' : 'image/jpeg',
      ),
    );
  }

  const fractions = ids.map(() => 0);
  while (true) {
    const rows = await downloader.query(ids);
    let pending = false;
    let failure: string | undefined;
    ids.forEach((id, i) => {
      const row = rows.find(r => r.id === id);
      if (!row) {
        failure ??= `Download do arquivo ${i + 1} cancelado`;
      } else if (row.status === 'failed') {
        const reason =
          row.reason < 1000 ? `HTTP ${row.reason}` : `erro ${row.reason}`;
        failure ??= `Falha ao baixar o arquivo ${i + 1} (${reason})`;
      } else if (row.status === 'successful') {
        fractions[i] = 1;
      } else {
        pending = true;
        fractions[i] =
          row.total > 0 ? Math.min(row.bytes / row.total, 0.99) : 0;
      }
    });
    report(fractions, onProgress);
    if (!pending) {
      if (failure) throw new Error(failure);
      return ids.length;
    }
    await new Promise<void>(resolve => setTimeout(resolve, POLL_MS));
  }
}

// iOS: downloads every item to the cache, then copies it into the gallery.
// `background` lets a transfer go on while the app is suspended, but the copy
// to the gallery only happens once the app runs again.
async function saveInApp(
  result: FetchResult,
  onProgress?: OnProgress,
): Promise<number> {
  const fractions = result.items.map(() => 0);
  for (const [i, item] of result.items.entries()) {
    const path = `${RNFS.CachesDirectoryPath}/${result.id}_${i + 1}.${extension(
      item,
    )}`;

    const { statusCode } = await RNFS.downloadFile({
      fromUrl: item.downloadUrl,
      toFile: path,
      background: true,
      progressInterval: POLL_MS,
      progress: ({ bytesWritten, contentLength }) => {
        if (contentLength <= 0) return;
        fractions[i] = Math.min(bytesWritten / contentLength, 0.99);
        report(fractions, onProgress);
      },
    }).promise;
    try {
      if (statusCode < 200 || statusCode >= 300) {
        throw new Error(
          `Falha ao baixar o arquivo ${i + 1} (HTTP ${statusCode})`,
        );
      }
      await CameraRoll.saveAsset(`file://${path}`, {
        type: item.type === 'video' ? 'video' : 'photo',
        album: 'InstaDownloader',
      });
    } finally {
      await RNFS.unlink(path).catch(() => {});
    }
    fractions[i] = 1;
    report(fractions, onProgress);
  }
  return fractions.length;
}
