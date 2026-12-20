import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Guarda o login (sessão do Supabase) no Keychain do iPhone / Keystore do Android,
 * em vez do armazenamento comum do app. O Keychain aceita valores pequenos,
 * então a sessão é dividida em pedaços de até 1800 caracteres.
 * Na web (só usada para testar) continua no localStorage.
 */
const CHUNK = 1800;
const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

async function readChunks(key: string): Promise<string | null> {
  const k = safeKey(key);
  const count = Number(await SecureStore.getItemAsync(`${k}.n`, opts));
  if (!count) return null;
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const part = await SecureStore.getItemAsync(`${k}.${i}`, opts);
    if (part == null) return null;
    parts.push(part);
  }
  return parts.join('');
}

async function removeChunks(key: string) {
  const k = safeKey(key);
  const count = Number(await SecureStore.getItemAsync(`${k}.n`, opts)) || 0;
  for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${k}.${i}`, opts);
  await SecureStore.deleteItemAsync(`${k}.n`, opts);
}

export const secureAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return localStorage.getItem(key);
    const value = await readChunks(key);
    if (value != null) return value;
    // versões antigas do app guardavam a sessão no localStorage: muda para o cofre e apaga de lá
    const legacy = localStorage.getItem(key);
    if (legacy != null) {
      await secureAuthStorage.setItem(key, legacy);
      localStorage.removeItem(key);
    }
    return legacy;
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') return localStorage.setItem(key, value);
    await removeChunks(key);
    const k = safeKey(key);
    const count = Math.ceil(value.length / CHUNK) || 1;
    for (let i = 0; i < count; i++) await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK), opts);
    await SecureStore.setItemAsync(`${k}.n`, String(count), opts);
  },
  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') return localStorage.removeItem(key);
    await removeChunks(key);
    localStorage.removeItem(key);
  },
};
