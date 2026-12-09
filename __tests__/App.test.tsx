/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { TextInput } from 'react-native';
import * as RNFS from '@dr.pogodin/react-native-fs';
import App from '../App';

const files: Record<string, string> = (RNFS as any).__files;
const KEY_PATH = '/docs/hiker_api_key';

beforeEach(() => {
  for (const k of Object.keys(files)) delete files[k];
});

async function render() {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  return tree;
}

const texts = (tree: ReactTestRenderer.ReactTestRenderer) =>
  JSON.stringify(tree.toJSON());

test('asks for the API key on first start and saves it', async () => {
  const tree = await render();
  expect(texts(tree)).toContain('Bem-vindo');

  const input = tree.root.findByType(TextInput);
  await ReactTestRenderer.act(async () => {
    input.props.onChangeText('  my-key  ');
  });
  await ReactTestRenderer.act(async () => {
    tree.root.findByType(TextInput).props.onSubmitEditing();
  });

  expect(files[KEY_PATH]).toBe('my-key');
  expect(texts(tree)).toContain('InstaDownloader');
});

test('goes straight to the main screen when a key is saved', async () => {
  files[KEY_PATH] = 'saved-key';
  const tree = await render();
  expect(texts(tree)).toContain('InstaDownloader');
  expect(texts(tree)).not.toContain('Bem-vindo');
});
