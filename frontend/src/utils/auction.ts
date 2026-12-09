import type { Auction, AuctionLiveData } from '@/types/auction';

export function mergeAuction(
  current: Auction,
  version: number,
  data: AuctionLiveData,
): Auction | null {
  if (version <= current.version) return null;
  const patch = Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined),
  ) as AuctionLiveData;
  return { ...current, ...patch, version };
}

export function replaceAuction(
  current: Auction,
  snapshot: Auction,
): Auction | null {
  return snapshot.version >= current.version
    ? { ...snapshot, serverTime: current.serverTime }
    : null;
}

export interface Countdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  done: boolean;
}

export function countdown(targetIso: string, nowMs: number): Countdown {
  const left = Math.max(0, Date.parse(targetIso) - nowMs);
  const total = Math.floor(left / 1000);
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    done: left === 0,
  };
}

const pad = (value: number) => String(value).padStart(2, '0');

export function formatCountdown({
  days,
  hours,
  minutes,
  seconds,
}: Countdown): string {
  const clock = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return days > 0 ? `${days} д ${clock}` : clock;
}
