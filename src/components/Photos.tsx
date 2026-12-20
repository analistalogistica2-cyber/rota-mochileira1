import Ionicons from '@expo/vector-icons/Ionicons';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { pickPhotos, usePhotoUri } from '@/lib/files';

import { colors, radius } from './theme';
import { Button, Row, tap, Txt } from './ui';

/** Foto guardada no app (abre do celular; baixa do servidor se ainda não tiver). */
export function TripPhoto({ storageKey, style, onPress }: { storageKey: string; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const { uri, loading } = usePhotoUri(storageKey);
  const body = (
    <View style={[styles.photo, style]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : loading ? (
        <ActivityIndicator color={colors.ink} />
      ) : (
        <Ionicons name="cloud-offline-outline" size={20} color={colors.muted} />
      )}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}>
      {body}
    </Pressable>
  );
}

/** Tela cheia para ver a foto, com botão de compartilhar (mandar no WhatsApp, salvar, postar). */
export function PhotoViewer({ storageKey, onClose, caption }: { storageKey: string | null; onClose: () => void; caption?: string }) {
  const insets = useSafeAreaInsets();
  const { uri } = usePhotoUri(storageKey);
  return (
    <Modal visible={storageKey !== null} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.viewer, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: 16 }}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fechar">
            <Ionicons name="close" size={28} color={colors.paper} />
          </Pressable>
          {uri && (
            <Pressable
              hitSlop={12}
              accessibilityLabel="Compartilhar foto"
              onPress={async () => {
                if (await Sharing.isAvailableAsync()) Sharing.shareAsync(uri, { mimeType: 'image/jpeg' });
              }}>
              <Ionicons name="share-outline" size={26} color={colors.paper} />
            </Pressable>
          )}
        </Row>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /> : <ActivityIndicator color={colors.paper} />}
        </View>
        {caption ? (
          <Txt size={15} color={colors.paper} style={{ paddingHorizontal: 20, textAlign: 'center' }}>
            {caption}
          </Txt>
        ) : null}
      </View>
    </Modal>
  );
}

/** Botões "Tirar foto" e "Da galeria". Chama onPicked com os endereços temporários. */
export function PhotoButtons({ onPicked, multiple, disabled }: { onPicked: (uris: string[]) => void; multiple?: boolean; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const run = async (src: 'camera' | 'library') => {
    setBusy(true);
    try {
      const uris = await pickPhotos(src, multiple);
      if (uris.length) onPicked(uris);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Row style={{ gap: 10 }}>
      <Button title="Tirar foto" icon="camera-outline" variant="ghost" small onPress={() => run('camera')} disabled={busy || disabled} style={{ flex: 1 }} />
      <Button title="Da galeria" icon="images-outline" variant="ghost" small onPress={() => run('library')} disabled={busy || disabled} style={{ flex: 1 }} />
    </Row>
  );
}

/** Miniatura de foto recém-escolhida (ainda temporária ou já guardada), com botão de tirar. */
export function Thumb({ uri, storageKey, onRemove, size = 84 }: { uri?: string; storageKey?: string; onRemove: () => void; size?: number }) {
  return (
    <View style={{ width: size, height: size }}>
      {storageKey ? (
        <TripPhoto storageKey={storageKey} style={{ width: size, height: size }} />
      ) : (
        <Image source={{ uri }} style={[styles.photo, { width: size, height: size }]} />
      )}
      <Pressable onPress={onRemove} hitSlop={8} style={styles.remove} accessibilityLabel="Tirar foto">
        <Ionicons name="close" size={14} color={colors.paper} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: {
    backgroundColor: colors.paperDeep,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewer: { flex: 1, backgroundColor: colors.ink, gap: 12 },
  remove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
