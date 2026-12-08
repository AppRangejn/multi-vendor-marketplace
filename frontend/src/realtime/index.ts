import { store } from '@/store';
import { RealtimeClient } from './client';
import { createSocket } from './socket';

export const realtime = new RealtimeClient(store, createSocket);
