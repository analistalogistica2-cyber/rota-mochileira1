import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { syncNow } from '@/lib/sync';
import { useData } from '@/store/data';
import { useStatus } from '@/store/status';

import { colors } from './theme';
import { Txt, type IconName } from './ui';

/** Estado da sincronização em uma linha discreta. Toque para sincronizar. */
export function SyncBadge() {
  const pending = useData((s) => s.outbox.length);
  const online = useStatus((s) => s.online);
  const syncing = useStatus((s) => s.syncing);
  const session = useStatus((s) => s.session);

  let icon: IconName = 'checkmark-circle';
  let text = 'Sincronizado';
  let color = colors.forest;

  if (!isSupabaseConfigured || !session) {
    icon = 'phone-portrait-outline';
    text = 'Salvo neste celular';
    color = colors.muted;
  } else if (!online) {
    icon = 'cloud-offline-outline';
    text = pending ? `Sem sinal, ${pending} para enviar` : 'Sem sinal';
    color = colors.stamp;
  } else if (syncing) {
    icon = 'sync';
    text = 'Sincronizando';
    color = colors.inkSoft;
  } else if (pending) {
    icon = 'cloud-upload-outline';
    text = `${pending} para enviar`;
    color = colors.inkSoft;
  }

  return (
    <Pressable onPress={() => syncNow()} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Ionicons name={icon} size={15} color={color} />
      <Txt weight="semibold" size={13} color={color}>
        {text}
      </Txt>
    </Pressable>
  );
}
