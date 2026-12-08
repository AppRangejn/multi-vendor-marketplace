import { io } from 'socket.io-client';
import { WS_LIMITS, WS_NAMESPACE, WS_PATH } from '@/constants/realtime';
import type { SocketFactory } from './client';

export const createSocket: SocketFactory = (auth) =>
  io(WS_NAMESPACE, {
    path: WS_PATH,
    autoConnect: false,
    transports: ['websocket'],
    reconnectionDelay: WS_LIMITS.RECONNECT_DELAY_MS,
    reconnectionDelayMax: WS_LIMITS.RECONNECT_DELAY_MAX_MS,
    auth,
  });
