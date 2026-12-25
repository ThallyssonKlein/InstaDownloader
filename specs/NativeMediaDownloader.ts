import { TurboModuleRegistry, type TurboModule } from 'react-native';

export type DownloadInfo = {
  id: number;
  status: string; // 'pending' | 'running' | 'paused' | 'successful' | 'failed'
  bytes: number;
  total: number; // -1 while the server hasn't told the size
  reason: number; // HTTP status or DownloadManager.ERROR_* when failed
};

// Android only: downloads run in the system's DownloadManager, so they keep
// going (with a progress notification) after the app leaves the screen or dies.
export interface Spec extends TurboModule {
  enqueue(url: string, fileName: string, mimeType: string): Promise<number>;
  // Ids missing from the answer were cancelled or removed.
  query(ids: number[]): Promise<DownloadInfo[]>;
}

export default TurboModuleRegistry.get<Spec>('MediaDownloader');
