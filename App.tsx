import { useCallback, useEffect, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useGpsSpeed } from './src/hooks/useGpsSpeed';
import { formatSpeed, SpeedUnit, unitLabel } from './src/utils/speed';

const UNIT_KEY = 'gpspeed.unit';

export default function App() {
  const gps = useGpsSpeed();
  const [settingsError, setSettingsError] = useState(false);
  const [unit, setUnit] = useState<SpeedUnit>('kmh');
  const [unitReady, setUnitReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(UNIT_KEY)
      .then((saved) => {
        if (saved === 'kmh' || saved === 'mph') {
          setUnit(saved);
        }
      })
      .catch(() => undefined)
      .finally(() => setUnitReady(true));
  }, []);

  const toggleUnit = useCallback(() => {
    if (!unitReady) return;
    setUnit((prev) => {
      const next: SpeedUnit = prev === 'kmh' ? 'mph' : 'kmh';
      AsyncStorage.setItem(UNIT_KEY, next).catch(() => undefined);
      return next;
    });
  }, [unitReady]);

  const speedText = formatSpeed(gps.speedMps, unit);
  const canRetry = gps.status === 'denied' || gps.status === 'unavailable' || gps.status === 'error';
  const openSettings = () => {
    setSettingsError(false);
    Linking.openSettings().catch(() => setSettingsError(true));
  };
  const showStatus = gps.status !== 'active' || Boolean(gps.message);
  const isWeb = Platform.OS === 'web';
  const statusMessage = isWeb && gps.status === 'denied'
    ? '브라우저 주소창의 사이트 설정에서 위치를 허용한 뒤 다시 확인해 주세요.'
    : isWeb && gps.status === 'unavailable'
      ? '현재 브라우저에서 위치를 사용할 수 없습니다. HTTPS 주소와 브라우저의 위치 지원 여부를 확인해 주세요.'
      : gps.message ?? '측정 중…';

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text accessibilityRole="header" style={styles.brand}>GPSpeed</Text>
        <View style={styles.container}>
          <Text style={styles.caption}>GPS 현재 속도</Text>

          <View style={styles.speedBlock}>
            <Text style={styles.speedValue} accessibilityLabel={unitReady && gps.speedMps !== null ? `속도 ${speedText} ${unitLabel(unit)}` : '속도 측정 대기'}>
              {unitReady ? speedText : '--'}
            </Text>
            <Pressable
              onPress={toggleUnit}
              disabled={!unitReady}
              accessibilityState={{ disabled: !unitReady }}
              style={({ pressed }) => [styles.unitButton, pressed && styles.unitPressed]}
              accessibilityRole="button"
              accessibilityLabel={`속도 단위 변경. 현재 ${unitLabel(unit)}`}
            >
              <Text style={styles.unitText}>{unitLabel(unit)}</Text>
              <Text style={styles.unitHint}>{unitReady ? '탭하여 전환' : '단위 불러오는 중…'}</Text>
            </Pressable>
          </View>

          {showStatus ? (
            <Text accessibilityLiveRegion="polite" style={styles.status}>{statusMessage}</Text>
          ) : (
            <Text style={styles.status}>
              {gps.accuracy != null
                ? `정확도 ±${Math.round(gps.accuracy)} m`
                : 'GPS 연결됨'}
            </Text>
          )}
          {canRetry && (
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" style={styles.action} onPress={() => { setSettingsError(false); gps.retry(); }}>
                <Text style={styles.actionText}>다시 확인</Text>
              </Pressable>
              {gps.status === 'denied' && !isWeb && (
                <Pressable accessibilityRole="button" style={styles.action} onPress={openSettings}>
                  <Text style={styles.actionText}>앱 설정 열기</Text>
                </Pressable>
              )}
              {gps.status === 'denied' && settingsError && (
                <Text accessibilityLiveRegion="polite" style={styles.status}>설정을 열지 못했습니다. 기기 설정에서 GPSpeed 위치 권한을 허용해 주세요.</Text>
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  actions: { alignItems: 'center', marginTop: 8 },
  action: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
  actionText: { color: '#BAE6FD', fontSize: 16, fontWeight: '600' },
  safe: {
    flex: 1,
    backgroundColor: '#0B1220',
  },
  scrollContent: { flexGrow: 1 },
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  brand: {
    alignSelf: 'center',
    marginTop: 28,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: '#F4F7FB',
  },
  caption: {
    marginBottom: 18,
    fontSize: 15,
    color: '#8FA0B8',
  },
  speedBlock: {
    alignItems: 'center',
  },
  speedValue: {
    fontSize: 96,
    lineHeight: 108,
    fontWeight: '200',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  unitButton: {
    marginTop: 8,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2A3A55',
    backgroundColor: '#121A2B',
  },
  unitPressed: {
    opacity: 0.75,
  },
  unitText: {
    fontSize: 28,
    fontWeight: '600',
    color: '#6EC1FF',
  },
  unitHint: {
    marginTop: 2,
    fontSize: 12,
    color: '#6B7C94',
  },
  status: {
    marginTop: 36,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    color: '#9AABC4',
    maxWidth: 280,
  },
});
