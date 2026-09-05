import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { create } from 'zustand';

interface NetworkState {
  isOnline: boolean;
  isSlow: boolean;
  setState: (s: NetInfoState) => void;
}

function deriveOnline(s: NetInfoState) {
  return Boolean(s.isConnected) && s.isInternetReachable !== false;
}

export const useNetworkStore = create<NetworkState>((set) => ({
  isOnline: true,
  isSlow: false,
  setState: (s) =>
    set({
      isOnline: deriveOnline(s),
      isSlow: s.type === 'cellular' && (s.details?.cellularGeneration === '2g' || s.details?.cellularGeneration === '3g'),
    }),
}));

/** Wire NetInfo into TanStack Query's online manager + the UI store. Call once at startup. */
export function startNetworkMonitor() {
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      const online = deriveOnline(state);
      setOnline(online);
      useNetworkStore.getState().setState(state);
    }),
  );
  void NetInfo.fetch().then((s) => useNetworkStore.getState().setState(s));
}

export const useIsOnline = () => useNetworkStore((s) => s.isOnline);
