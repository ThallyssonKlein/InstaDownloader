import * as RNFS from '@dr.pogodin/react-native-fs';

// The user's HikerAPI key lives in a file inside the app's private documents
// directory (sandboxed per app on Android and iOS, removed on uninstall).
const KEY_PATH = `${RNFS.DocumentDirectoryPath}/hiker_api_key`;

export async function loadApiKey(): Promise<string> {
  try {
    if (!(await RNFS.exists(KEY_PATH))) return '';
    return (await RNFS.readFile(KEY_PATH, 'utf8')).trim();
  } catch {
    return '';
  }
}

export async function saveApiKey(key: string): Promise<void> {
  await RNFS.writeFile(KEY_PATH, key.trim(), 'utf8');
}

export async function clearApiKey(): Promise<void> {
  if (await RNFS.exists(KEY_PATH)) await RNFS.unlink(KEY_PATH);
}
