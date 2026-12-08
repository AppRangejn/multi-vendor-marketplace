import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { CONNECTION_STATUS, type ConnectionStatus } from '@/constants/realtime';

export interface RealtimeState {
  status: ConnectionStatus;
}

const initialState: RealtimeState = { status: CONNECTION_STATUS.IDLE };

const realtimeSlice = createSlice({
  name: 'realtime',
  initialState,
  reducers: {
    connectionChanged(state, action: PayloadAction<ConnectionStatus>) {
      state.status = action.payload;
    },
  },
  selectors: {
    selectConnectionStatus: (state) => state.status,
  },
});

export const { connectionChanged } = realtimeSlice.actions;
export const { selectConnectionStatus } = realtimeSlice.selectors;
export default realtimeSlice;
