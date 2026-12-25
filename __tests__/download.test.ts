/**
 * @format
 */

import { Platform } from 'react-native';
import NativeDownloader from '../specs/NativeMediaDownloader';
import { saveToGallery, type Progress } from '../src/download';

jest.mock('../specs/NativeMediaDownloader', () => ({
  __esModule: true,
  default: { enqueue: jest.fn(), query: jest.fn() },
}));

const enqueue = NativeDownloader!.enqueue as jest.Mock;
const query = NativeDownloader!.query as jest.Mock;

const result = {
  id: '42',
  items: [
    { type: 'video' as const, downloadUrl: 'https://cdn/a' },
    { type: 'image' as const, downloadUrl: 'https://cdn/b' },
  ],
};

const row = (
  id: number,
  status: string,
  bytes = 0,
  total = -1,
  reason = 0,
) => ({
  id,
  status,
  bytes,
  total,
  reason,
});

beforeEach(() => {
  Platform.OS = 'android';
  enqueue.mockReset().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
  query.mockReset();
});

test('enqueues every file and reports progress until all finish', async () => {
  query
    .mockResolvedValueOnce([row(1, 'running', 50, 100), row(2, 'pending')])
    .mockResolvedValueOnce([row(1, 'successful'), row(2, 'successful')]);
  const seen: Progress[] = [];

  await expect(saveToGallery(result, p => seen.push(p))).resolves.toBe(2);

  expect(enqueue.mock.calls[0][1]).toMatch(/^42_1_\d+\.mp4$/);
  expect(enqueue.mock.calls[1][2]).toBe('image/jpeg');
  expect(seen).toEqual([
    { done: 0, total: 2, fraction: 0.25 },
    { done: 2, total: 2, fraction: 1 },
  ]);
});

test('waits for the other files before reporting a failure', async () => {
  query
    .mockResolvedValueOnce([
      row(1, 'failed', 0, -1, 404),
      row(2, 'paused', 1, 10),
    ])
    .mockResolvedValueOnce([
      row(1, 'failed', 0, -1, 404),
      row(2, 'successful'),
    ]);

  await expect(saveToGallery(result)).rejects.toThrow('arquivo 1 (HTTP 404)');
  expect(query).toHaveBeenCalledTimes(2);
});

test('stops when a download is cancelled from the notification', async () => {
  query.mockResolvedValueOnce([row(2, 'successful')]);

  await expect(saveToGallery(result)).rejects.toThrow('arquivo 1 cancelado');
});
