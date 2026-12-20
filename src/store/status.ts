import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

/** Estado de execução (não fica salvo): sessão, internet e sincronização. */
type StatusState = {
  session: Session | null;
  authReady: boolean;
  online: boolean;
  syncing: boolean;
  lastError: string | null;
  set: (patch: Partial<Omit<StatusState, 'set'>>) => void;
};

export const useStatus = create<StatusState>()((set) => ({
  session: null,
  authReady: false,
  online: true,
  syncing: false,
  lastError: null,
  set: (patch) => set(patch),
}));

export const currentUserId = () => useStatus.getState().session?.user.id ?? null;
