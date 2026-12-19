export type GpsStatus = 'requesting' | 'denied' | 'unavailable' | 'waiting' | 'active' | 'error';
export type GpsSpeedState = {
  status: GpsStatus;
  speedMps: number | null;
  accuracy: number | null;
  message: string | null;
};

type Permission = { granted: boolean; canAskAgain: boolean };
type Sample = { speed: number | null; accuracy: number | null };
type WatchFailure = 'permission' | 'provider';
type Subscription = { remove(): void };
type Dependencies = {
  hasServices(): Promise<boolean>;
  getPermission(): Promise<Permission>;
  requestPermission(): Promise<Permission>;
  watch(onSample: (sample: Sample) => void, onFailure: (failure: WatchFailure) => void): Promise<Subscription>;
  publish(state: GpsSpeedState): void;
};

export const checkingState: GpsSpeedState = {
  status: 'requesting',
  speedMps: null,
  accuracy: null,
  message: '위치 서비스와 권한을 확인하는 중…',
};

export function createGpsLifecycle(deps: Dependencies) {
  let active = false;
  let disposed = false;
  let generation = 0;
  let pending: { generation: number; prompt: boolean } | null = null;
  let running = false;
  let watcher: Subscription | null = null;

  function status(next: GpsStatus, message: string) {
    deps.publish({ status: next, speedMps: null, accuracy: null, message });
  }

  function invalidate() {
    generation++;
    const old = watcher;
    watcher = null;
    old?.remove();
  }

  async function pump() {
    if (running) return;
    running = true;
    try {
      while (pending && !disposed) {
        const job = pending;
        pending = null;
        const current = () => active && !disposed && job.generation === generation;
        try {
          const enabled = await deps.hasServices();
          if (!current()) continue;
          if (!enabled) {
            status('unavailable', '기기에서 위치 서비스(GPS)를 켜고 다시 확인해 주세요.');
            continue;
          }
          let permission = await deps.getPermission();
          if (!current()) continue;
          if (!permission.granted && permission.canAskAgain && job.prompt) {
            permission = await deps.requestPermission();
            if (!current()) continue;
          }
          if (!permission.granted) {
            status('denied', '위치 권한이 필요합니다. 다시 확인하거나 기기 설정에서 허용해 주세요.');
            continue;
          }
          status('waiting', 'GPS 신호를 찾는 중… 야외에서 더 정확합니다.');
          const next = await deps.watch(({ speed, accuracy }) => {
            if (!current()) return;
            const speedMps = speed !== null && Number.isFinite(speed) && speed >= 0 ? speed : null;
            deps.publish({
              status: speedMps === null ? 'waiting' : 'active',
              speedMps,
              accuracy: accuracy !== null && Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null,
              message: speedMps === null ? 'GPS 속도 신호를 찾는 중…' : null,
            });
          }, failure => {
            if (!current()) return;
            if (failure === 'permission') {
              invalidate();
              status('denied', '위치 권한이 필요합니다. 다시 확인하거나 기기 설정에서 허용해 주세요.');
            } else {
              // A browser can deliver a new good sample after a temporary provider error.
              // In the meantime, do not present the old speed as current.
              status('error', 'GPS 신호를 받지 못했습니다. 연결을 확인하거나 다시 확인해 주세요.');
            }
          });
          if (current()) watcher = next;
          else next.remove();
        } catch {
          if (current()) status('error', '위치 정보를 가져오지 못했습니다. 다시 확인해 주세요.');
        }
      }
    } finally {
      running = false;
    }
  }

  function restart(prompt: boolean) {
    if (!active || disposed) return;
    invalidate();
    pending = { generation, prompt };
    deps.publish(checkingState);
    void pump();
  }

  return {
    foreground(prompt = false) {
      if (disposed || active) return;
      active = true;
      restart(prompt);
    },
    background() {
      if (!active) return;
      active = false;
      pending = null;
      invalidate();
      status('waiting', '앱으로 돌아오면 GPS를 다시 확인합니다.');
    },
    retry() {
      if (!running) restart(true);
    },
    dispose() {
      disposed = true;
      pending = null;
      invalidate();
    },
  };
}
