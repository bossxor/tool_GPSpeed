import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';
import { checkingState, createGpsLifecycle } from './gpsLifecycle';
import { watchNativeGps } from './nativeGpsWatch';

export function useGpsSpeed() {
  const [state, setState] = useState(checkingState);
  const lifecycleRef = useRef<ReturnType<typeof createGpsLifecycle> | null>(null);

  useEffect(() => {
    const lifecycle = createGpsLifecycle({
      hasServices: () => Platform.OS === 'web'
        ? Promise.resolve(typeof navigator.geolocation?.watchPosition === 'function')
        : Location.hasServicesEnabledAsync(),
      getPermission: Location.getForegroundPermissionsAsync,
      requestPermission: Location.requestForegroundPermissionsAsync,
      watch: (onSample, onFailure) => {
        if (Platform.OS === 'web') {
          // Browser watch IDs are independent of Expo's native subscription counter.
          // Keep the actual ID so the browser tears down the same watch it created.
          const geolocation = navigator.geolocation;
          const browserWatchId = geolocation.watchPosition(({ coords }) => {
            onSample({ speed: coords.speed, accuracy: coords.accuracy });
          }, error => {
            onFailure(error.code === error.PERMISSION_DENIED ? 'permission' : 'provider');
          }, { enableHighAccuracy: true, timeout: 15_000 });
          return Promise.resolve({ remove: () => geolocation.clearWatch(browserWatchId) });
        }
        return watchNativeGps(
          (sample, failure) => Location.watchPositionAsync({
            accuracy: Location.Accuracy.BestForNavigation,
            timeInterval: 500,
            distanceInterval: 0,
            ...(Platform.OS === 'android' ? { mayShowUserSettingsDialog: false } : {}),
          }, sample, failure),
          onSample,
          onFailure,
        );
      },
      publish: setState,
    });
    lifecycleRef.current = lifecycle;
    const listener = AppState.addEventListener('change', next => {
      if (next === 'background') lifecycle.background();
      else if (next === 'active') lifecycle.foreground();
    });
    if (AppState.currentState !== 'background') lifecycle.foreground(true);

    return () => {
      listener.remove();
      lifecycle.dispose();
      lifecycleRef.current = null;
    };
  }, []);

  const retry = useCallback(() => lifecycleRef.current?.retry(), []);
  return { ...state, retry };
}
