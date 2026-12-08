import { combineSlices } from '@reduxjs/toolkit';
import { baseApi } from './api/base.api';
import authSlice from './slices/auth.slice';

export const rootReducer = combineSlices(baseApi, authSlice);
