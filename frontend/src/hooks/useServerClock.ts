import { useEffect, useMemo, useState } from 'react';
import { COUNTDOWN_TICK_MS } from '@/constants/auction';

export function clockOffset(
  serverTime: string | undefined,
  receivedAt: number,
): number {
  if (!serverTime) return 0;
  const server = Date.parse(serverTime);
  return Number.isFinite(server) ? server - receivedAt : 0;
}

export function useServerNow(offsetMs: number, active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), COUNTDOWN_TICK_MS);
    return () => clearInterval(timer);
  }, [active]);
  return now + offsetMs;
}

export function useClockOffset(
  serverTime: string | undefined,
  fulfilledAt: number | undefined,
) {
  return useMemo(
    () =>
      fulfilledAt === undefined ? 0 : clockOffset(serverTime, fulfilledAt),
    [serverTime, fulfilledAt],
  );
}
