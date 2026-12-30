/** Keep both Expo channels connected: the subscription promise only reports setup errors. */
export function watchNativeGps<S>(
  subscribe: (
    sample: (position: { coords: { speed: number | null; accuracy: number | null } }) => void,
    failure: (reason: string) => void,
  ) => Promise<S>,
  onSample: (sample: { speed: number | null; accuracy: number | null }) => void,
  onFailure: (failure: 'provider') => void,
): Promise<S> {
  return subscribe(
    ({ coords }) => onSample({ speed: coords.speed, accuracy: coords.accuracy }),
    () => onFailure('provider'),
  );
}
