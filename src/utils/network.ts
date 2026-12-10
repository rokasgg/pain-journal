import { onlineManager } from '@tanstack/react-query';

// The only importer of @react-native-community/netinfo. It tells TanStack
// Query whether the device is online, so queries pause while offline and
// resume (and refetch) when the connection returns. The native module is
// loaded dynamically so an old build without it keeps working (queries then
// just behave as before: always "online").
export function startNetworkMonitoring(): () => void {
  let stop: (() => void) | null = null;
  let cancelled = false;

  import('@react-native-community/netinfo')
    .then(({ default: NetInfo }) => {
      if (cancelled) return;
      stop = NetInfo.addEventListener((state) => {
        // isInternetReachable is null while still being determined: treat only
        // an explicit false (or no connection) as offline.
        onlineManager.setOnline(state.isConnected !== false && state.isInternetReachable !== false);
      });
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    stop?.();
  };
}
