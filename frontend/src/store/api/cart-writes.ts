export interface CartWritesState {
  pending: number;
  failure: unknown;
}

let state: CartWritesState = { pending: 0, failure: null };
const listeners = new Set<() => void>();

const update = (next: Partial<CartWritesState>): void => {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
};

export const cartWrites = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  snapshot: (): CartWritesState => state,
  started: (): void => update({ pending: state.pending + 1, failure: null }),
  settled: (failure?: unknown): number => {
    update({
      pending: state.pending - 1,
      failure: failure === undefined ? state.failure : failure,
    });
    return state.pending;
  },
  dismissFailure: (): void => {
    if (state.failure !== null) update({ failure: null });
  },
};
