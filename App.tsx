import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { fetchMedia, type FetchResult } from './src/api';
import { clearApiKey, loadApiKey, saveApiKey } from './src/apiKey';
import {
  ensureGalleryPermission,
  saveToGallery,
  type Progress,
} from './src/download';

type Status =
  | { kind: 'idle' }
  | { kind: 'fetching' }
  | ({ kind: 'saving' } & Progress)
  | { kind: 'done'; count: number }
  | { kind: 'error'; message: string };

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

// No key yet → first-run screen. With a key → Home, with the settings opened
// in a modal so the current search survives a trip to the settings.
function Root() {
  const [apiKey, setApiKey] = useState<string | null>(null); // null = loading
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    loadApiKey().then(setApiKey);
  }, []);

  async function save(key: string) {
    await saveApiKey(key);
    setApiKey(key);
    setSettingsOpen(false);
  }

  async function remove() {
    await clearApiKey();
    setSettingsOpen(false);
    setApiKey('');
  }

  if (apiKey === null) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!apiKey) return <ApiKeyScreen onSave={save} />;

  return (
    <>
      <Home apiKey={apiKey} onOpenSettings={() => setSettingsOpen(true)} />
      <Modal
        visible={settingsOpen}
        animationType="slide"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <SafeAreaProvider>
          <ApiKeyScreen
            initialKey={apiKey}
            onSave={save}
            onCancel={() => setSettingsOpen(false)}
            onRemove={remove}
          />
        </SafeAreaProvider>
      </Modal>
    </>
  );
}

// First-run setup when `onCancel` is absent, settings screen otherwise.
function ApiKeyScreen({
  initialKey = '',
  onSave,
  onCancel,
  onRemove,
}: {
  initialKey?: string;
  onSave: (key: string) => Promise<void>;
  onCancel?: () => void;
  onRemove?: () => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const [key, setKey] = useState(initialKey);
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const isSettings = !!onCancel;

  async function submit() {
    if (!key.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(key.trim());
    } catch (e: any) {
      Alert.alert('Erro ao salvar', e?.message ?? String(e));
      setSaving(false);
    }
  }

  function confirmRemove() {
    Alert.alert('Remover chave', 'O app vai pedir uma nova chave.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => onRemove?.() },
    ]);
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>
          {isSettings ? 'Configurações' : 'Bem-vindo'}
        </Text>

        <Text style={styles.subtitle}>
          {isSettings
            ? 'Chave da HikerAPI usada para buscar as mídias.'
            : 'Para usar o app, informe sua chave da HikerAPI. Ela fica salva só neste aparelho.'}
        </Text>

        <TextInput
          style={styles.input}
          placeholderTextColor="#999"
          placeholder="Sua chave da HikerAPI"
          value={key}
          onChangeText={setKey}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={!visible}
          returnKeyType="done"
          onSubmitEditing={submit}
          editable={!saving}
        />

        <Pressable onPress={() => setVisible(v => !v)}>
          <Text style={styles.link}>
            {visible ? 'Ocultar chave' : 'Mostrar chave'}
          </Text>
        </Pressable>

        <View style={styles.row}>
          {onCancel && (
            <Button
              label="Cancelar"
              onPress={onCancel}
              variant="secondary"
              disabled={saving}
            />
          )}
          <Button
            label="Salvar"
            onPress={submit}
            disabled={saving || !key.trim()}
          />
        </View>

        <Pressable onPress={() => Linking.openURL('https://hikerapi.com')}>
          <Text style={styles.link}>
            Não tem uma chave? Crie em hikerapi.com
          </Text>
        </Pressable>

        {onRemove && initialKey ? (
          <Pressable onPress={confirmRemove} disabled={saving}>
            <Text style={[styles.link, styles.danger]}>
              Remover chave deste aparelho
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Home({
  apiKey,
  onOpenSettings,
}: {
  apiKey: string;
  onOpenSettings: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [link, setLink] = useState('');
  const [result, setResult] = useState<FetchResult | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const busy = status.kind === 'fetching' || status.kind === 'saving';

  async function paste() {
    const text = await Clipboard.getString();
    if (text) setLink(text.trim());
  }

  async function search() {
    if (!link.trim()) return;
    setResult(null);
    setStatus({ kind: 'fetching' });
    try {
      setResult(await fetchMedia(link, apiKey));
      setStatus({ kind: 'idle' });
    } catch (e: any) {
      setStatus({ kind: 'error', message: e?.message ?? String(e) });
    }
  }

  async function download() {
    if (!result) return;
    if (!(await ensureGalleryPermission())) {
      Alert.alert(
        'Permissão negada',
        'Autorize o acesso à galeria para salvar os arquivos.',
      );
      return;
    }
    setStatus({
      kind: 'saving',
      done: 0,
      total: result.items.length,
      fraction: 0,
    });
    try {
      const count = await saveToGallery(result, progress =>
        setStatus({ kind: 'saving', ...progress }),
      );
      setStatus({ kind: 'done', count });
    } catch (e: any) {
      setStatus({ kind: 'error', message: e?.message ?? String(e) });
    }
  }

  const videos = result?.items.filter(i => i.type === 'video').length ?? 0;
  const images = (result?.items.length ?? 0) - videos;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.title}>InstaDownloader</Text>
          <Pressable
            onPress={onOpenSettings}
            hitSlop={12}
            accessibilityLabel="Configurações"
          >
            <Text style={styles.settingsIcon}>⚙</Text>
          </Pressable>
        </View>

        <Text style={styles.subtitle}>
          Cole o link de um post, reel, carrossel ou story.
        </Text>

        <TextInput
          style={styles.input}
          placeholderTextColor="#999"
          placeholder="https://www.instagram.com/reel/..."
          value={link}
          onChangeText={setLink}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="search"
          onSubmitEditing={search}
          editable={!busy}
        />

        <View style={styles.row}>
          <Button
            label="Colar"
            onPress={paste}
            variant="secondary"
            disabled={busy}
          />
          <Button
            label="Buscar"
            onPress={search}
            disabled={busy || !link.trim()}
          />
        </View>

        {status.kind === 'fetching' && (
          <ActivityIndicator style={styles.spacer} />
        )}

        {status.kind === 'error' && (
          <Text style={styles.error}>{status.message}</Text>
        )}

        {result && (
          <View style={styles.card}>
            {result.thumbnailUrl && (
              <Image
                source={{ uri: result.thumbnailUrl }}
                style={styles.thumb}
                resizeMode="cover"
              />
            )}
            <Text style={styles.meta}>
              {[
                videos && `${videos} vídeo(s)`,
                images && `${images} imagem(ns)`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {result.caption ? (
              <Text style={styles.caption} numberOfLines={4}>
                {result.caption}
              </Text>
            ) : null}

            <Button
              label={
                status.kind === 'saving'
                  ? 'Baixando...'
                  : 'Baixar para a galeria'
              }
              onPress={download}
              disabled={busy}
            />
            {status.kind === 'saving' && <ProgressBar {...status} />}
            {status.kind === 'done' && (
              <Text style={styles.success}>
                {status.count} arquivo(s) salvo(s) na galeria ✓
              </Text>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ProgressBar({ done, total, fraction }: Progress) {
  const percent = Math.floor(fraction * 100);
  return (
    <View style={styles.progress}>
      <View
        style={styles.progressTrack}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
      >
        <View style={[styles.progressFill, { width: `${percent}%` }]} />
      </View>
      <Text style={styles.progressText}>
        {percent}%{total > 1 && ` · ${done} de ${total} arquivos`}
      </Text>
      {Platform.OS === 'android' && (
        <Text style={styles.progressText}>
          Pode sair do app: o download continua.
        </Text>
      )}
    </View>
  );
}

function Button({
  label,
  onPress,
  disabled,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
}) {
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.7 },
      ]}
    >
      <Text style={[styles.buttonText, !primary && { color: '#111' }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fafafa' },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingsIcon: { fontSize: 26, color: '#444' },
  link: { color: '#d62976', fontSize: 15, fontWeight: '500' },
  danger: { color: '#c62828' },
  content: { padding: 20, gap: 14 },
  title: { fontSize: 28, fontWeight: '700', color: '#111' },
  subtitle: { fontSize: 15, color: '#666' },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    // The app is always light, but the Android theme follows the system, whose
    // dark mode would otherwise make the typed text white.
    color: '#111',
  },
  row: { flexDirection: 'row', gap: 10 },
  button: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonPrimary: { backgroundColor: '#d62976' },
  buttonSecondary: { backgroundColor: '#eee' },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  spacer: { marginTop: 12 },
  progress: { gap: 6 },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#eee',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#d62976' },
  progressText: { color: '#666', fontSize: 13, textAlign: 'center' },
  error: { color: '#c62828', fontSize: 15 },
  success: { color: '#2e7d32', fontSize: 15, textAlign: 'center' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  thumb: {
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: 10,
    backgroundColor: '#eee',
  },
  meta: { fontWeight: '600', color: '#111' },
  caption: { color: '#444' },
});
