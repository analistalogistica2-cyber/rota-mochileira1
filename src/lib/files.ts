import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { getData } from '@/store/data';
import { useStatus } from '@/store/status';

import { newId } from './ids';
import { supabase } from './supabase';

/**
 * Fotos do app (diário e carteira).
 * Cada foto tem uma "chave" que é o caminho no Storage: <trip_id>/<arquivo>.jpg
 * (ou <trip_id>/privado/<arquivo>.jpg para documentos que só o dono vê).
 * A mesma chave dá o nome do arquivo no celular, então tudo abre sem internet.
 */

export const BUCKET = 'trip-files';
const isWeb = Platform.OS === 'web';

function folder(): Directory {
  const dir = new Directory(Paths.document, 'trip-files');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function localFile(key: string): File {
  return new File(folder(), key.replace(/\//g, '__'));
}

export function hasLocal(key: string): boolean {
  if (isWeb) return false;
  try {
    return localFile(key).exists;
  } catch {
    return false;
  }
}

/** Pede a foto (câmera ou galeria). Devolve os endereços temporários escolhidos. */
export async function pickPhotos(source: 'camera' | 'library', multiple = false): Promise<string[]> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Câmera', 'Libere o acesso à câmera nos Ajustes do celular para tirar a foto.');
      return [];
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
    return res.canceled ? [] : res.assets.map((a) => a.uri);
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.6,
    allowsMultipleSelection: multiple,
    selectionLimit: multiple ? 8 : 1,
  });
  return res.canceled ? [] : res.assets.map((a) => a.uri);
}

/** Copia a foto escolhida para a pasta do app e coloca na fila de envio. Devolve a chave. */
export function storePhoto(tempUri: string, tripId: string, privado = false): string {
  const key = `${tripId}/${privado ? 'privado/' : ''}${newId()}.jpg`;
  if (!isWeb) {
    const src = new File(tempUri);
    src.copySync(localFile(key));
  }
  getData().queueUpload(key);
  return key;
}

/** Tira fotos do celular e marca para apagar no Storage. */
export function discardPhotos(keys: string[]) {
  if (keys.length === 0) return;
  for (const k of keys) {
    try {
      const f = localFile(k);
      if (f.exists) f.delete();
    } catch {
      // ignora
    }
  }
  getData().queueFileDelete(keys);
}

function isNetworkError(message: string) {
  return /network|fetch|timeout|offline|Failed to/i.test(message);
}

/** Envia as fotos pendentes. Chamado pela sincronização depois de enviar as linhas. */
export async function uploadPending() {
  if (!supabase || isWeb) return;
  for (const key of [...getData().uploads]) {
    const file = localFile(key);
    if (!file.exists) {
      getData().uploadDone(key);
      continue;
    }
    const bytes = await file.bytes();
    const { error } = await supabase.storage.from(BUCKET).upload(key, bytes, { contentType: 'image/jpeg', upsert: true });
    if (!error) {
      getData().uploadDone(key);
      continue;
    }
    if (isNetworkError(error.message)) throw new Error('Sem conexão');
    // sem permissão (ex.: viagem ainda não existe no servidor): tenta na próxima sincronização
    useStatus.getState().set({ lastError: `foto: ${error.message}` });
  }
}

export async function deletePending() {
  if (!supabase) return;
  const keys = [...getData().fileDeletes];
  if (keys.length === 0) return;
  const { error } = await supabase.storage.from(BUCKET).remove(keys);
  if (!error) getData().fileDeleteDone(keys);
  else if (isNetworkError(error.message)) throw new Error('Sem conexão');
  else getData().fileDeleteDone(keys); // arquivo já não existe ou sem permissão: não insiste
}

const downloading = new Map<string, Promise<string | null>>();

/** Garante a foto no celular (baixa do Storage se precisar). Devolve o endereço local ou null. */
export function ensureLocal(key: string): Promise<string | null> {
  if (hasLocal(key)) return Promise.resolve(localFile(key).uri);
  if (!supabase || !useStatus.getState().session || !useStatus.getState().online) return Promise.resolve(null);
  const running = downloading.get(key);
  if (running) return running;
  const job = (async () => {
    try {
      const { data, error } = await supabase!.storage.from(BUCKET).createSignedUrl(key, 600);
      if (error || !data?.signedUrl) return null;
      if (isWeb) return data.signedUrl;
      const f = await File.downloadFileAsync(data.signedUrl, localFile(key), { idempotent: true });
      return f.uri;
    } catch {
      return null;
    } finally {
      downloading.delete(key);
    }
  })();
  downloading.set(key, job);
  return job;
}

/** Endereço para mostrar a foto: local na hora; se não tiver, tenta baixar. */
export function usePhotoUri(key: string | null | undefined): { uri: string | null; loading: boolean } {
  const [fetched, setFetched] = useState<{ key: string; uri: string | null } | null>(null);
  const online = useStatus((s) => s.online);
  const localUri = key && hasLocal(key) ? localFile(key).uri : null;

  useEffect(() => {
    if (!key || localUri) return;
    let alive = true;
    ensureLocal(key).then((u) => {
      if (alive) setFetched({ key, uri: u });
    });
    return () => {
      alive = false;
    };
  }, [key, localUri, online]);

  const uri = localUri ?? (fetched && fetched.key === key ? fetched.uri : null);
  return { uri, loading: !!key && !localUri && fetched?.key !== key };
}

/** Baixa as fotos da carteira para funcionarem sem sinal (roda depois de sincronizar). */
export async function prefetchDocuments() {
  const docs = Object.values(getData().rows.documents);
  for (const d of docs) {
    if (d.photo && !hasLocal(d.photo)) await ensureLocal(d.photo);
  }
}
