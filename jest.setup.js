/* eslint-env jest */
jest.mock('@react-native-clipboard/clipboard', () =>
  require('@react-native-clipboard/clipboard/jest/clipboard-mock'),
);

// In-memory file system, enough for the API key storage.
jest.mock('@dr.pogodin/react-native-fs', () => {
  const files = {};
  return {
    __files: files,
    DocumentDirectoryPath: '/docs',
    CachesDirectoryPath: '/cache',
    exists: jest.fn(async p => p in files),
    readFile: jest.fn(async p => files[p]),
    writeFile: jest.fn(async (p, data) => {
      files[p] = data;
    }),
    unlink: jest.fn(async p => {
      delete files[p];
    }),
  };
});

jest.mock('@react-native-camera-roll/camera-roll', () => ({
  CameraRoll: { saveAsset: jest.fn() },
}));

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
