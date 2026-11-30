import { create } from 'zustand';
import { mergePulls } from './merge';
import { generateSample, SAMPLE_UID } from './sample';
import * as storage from './storage';
import type { AccountMeta, Pull } from './types';

export interface AddPullsInfo {
  timezone?: number | null;
  region?: string | null;
  demo?: boolean;
  /** Make this account the one on screen. Defaults to true. */
  activate?: boolean;
}

interface WishState {
  ready: boolean;
  /** False when the browser refuses to save data, for example in some private windows. */
  persistent: boolean;
  accounts: AccountMeta[];
  activeUid: string | null;
  /** Pulls per account, oldest first. */
  pulls: Record<string, Pull[]>;

  init: () => Promise<void>;
  setActive: (uid: string) => void;
  /** Merges pulls into an account and saves. Resolves with how many were new. */
  addPulls: (uid: string, incoming: readonly Pull[], info?: AddPullsInfo) => Promise<number>;
  loadSample: () => Promise<void>;
  removeAccount: (uid: string) => Promise<void>;
  clearAll: () => Promise<void>;
}

export const useWishStore = create<WishState>((set, get) => {
  /** Saving can fail (blocked storage, full disk). The app keeps working from memory. */
  const persist = async (task: () => Promise<void>) => {
    try {
      await task();
    } catch {
      if (get().persistent) set({ persistent: false });
    }
  };

  const persistMeta = () =>
    persist(() => storage.saveMeta({ accounts: get().accounts, activeUid: get().activeUid }));

  return {
    ready: false,
    persistent: true,
    accounts: [],
    activeUid: null,
    pulls: {},

    async init() {
      if (get().ready) return;
      try {
        const snapshot = await storage.loadSnapshot();
        const activeUid = snapshot.accounts.some((a) => a.uid === snapshot.activeUid)
          ? snapshot.activeUid
          : (snapshot.accounts[0]?.uid ?? null);
        set({ accounts: snapshot.accounts, activeUid, pulls: snapshot.pulls, ready: true });
      } catch {
        set({ ready: true, persistent: false });
      }
    },

    setActive(uid) {
      if (!get().accounts.some((account) => account.uid === uid)) return;
      set({ activeUid: uid });
      void persistMeta();
    },

    async addPulls(uid, incoming, info = {}) {
      let added = 0;
      set((state) => {
        const result = mergePulls(state.pulls[uid] ?? [], incoming);
        added = result.added;
        const previous = state.accounts.find((account) => account.uid === uid);
        const meta: AccountMeta = {
          uid,
          timezone: info.timezone ?? previous?.timezone ?? null,
          region: info.region ?? previous?.region ?? null,
          updatedAt: Date.now(),
          ...((info.demo ?? previous?.demo) ? { demo: true } : {}),
        };
        return {
          pulls: { ...state.pulls, [uid]: result.merged },
          accounts: previous
            ? state.accounts.map((account) => (account.uid === uid ? meta : account))
            : [...state.accounts, meta],
          activeUid: info.activate === false ? (state.activeUid ?? uid) : uid,
        };
      });

      await persist(async () => {
        await storage.savePulls(uid, get().pulls[uid]);
        await storage.saveMeta({ accounts: get().accounts, activeUid: get().activeUid });
      });
      if (!info.demo) void storage.requestPersistence();
      return added;
    },

    async loadSample() {
      await get().addPulls(SAMPLE_UID, generateSample(), { demo: true, timezone: 8, region: 'os_asia' });
    },

    // Deletions are saved before the screen updates, so a quick reload can never bring data back.
    async removeAccount(uid) {
      const { accounts: before, activeUid: wasActive } = get();
      const accounts = before.filter((account) => account.uid !== uid);
      const activeUid = wasActive === uid ? (accounts[0]?.uid ?? null) : wasActive;

      await persist(async () => {
        await storage.deletePulls(uid);
        await storage.saveMeta({ accounts, activeUid });
      });
      set((state) => {
        const { [uid]: _removed, ...pulls } = state.pulls;
        return { accounts: state.accounts.filter((account) => account.uid !== uid), pulls, activeUid };
      });
    },

    async clearAll() {
      await persist(() => storage.deleteEverything(get().accounts.map((account) => account.uid)));
      set({ accounts: [], activeUid: null, pulls: {} });
    },
  };
});
