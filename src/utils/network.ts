import { onlineManager } from '@tanstack/react-query';
import { NativeModules, TurboModuleRegistry } from 'react-native';

// The only importer of @react-native-community/netinfo. It tells TanStack
// Query whether the device is online, so queries pause while offline and
// resume (and refetch) when the connection returns. The native module is
// loaded dynamically so an old build without it keeps working (queries then
// just behave as before: always "online").
// netinfo throws while it *loads* when its native side is missing (an older
// build / Expo Go), and Metro reports that as a fatal error even inside a
// try/catch or .catch(). So look for the native module first and only import
// the library when it exists.
function hasNativeNetInfo(): boolean {
  try {
    return !!(TurboModuleRegistry.get('RNCNetInfo') ?? NativeModules.RNCNetInfo);
  } catch {
    return false;
  }
}

export function startNetworkMonitoring(): () => void {
  if (!hasNativeNetInfo()) return () => {};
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
