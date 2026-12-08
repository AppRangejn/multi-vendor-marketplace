export const CIRCUIT_STATE = {
  CLOSED: 'closed',
  OPEN: 'open',
  HALF_OPEN: 'half_open',
} as const;
export type CircuitState = (typeof CIRCUIT_STATE)[keyof typeof CIRCUIT_STATE];

export class CircuitOpenError extends Error {
  constructor() {
    super('Circuit is open');
    this.name = CircuitOpenError.name;
  }
}

export interface CircuitBreakerOptions {
  failureThreshold: number;
  openDurationMs: number;
  now?: () => number;
}

export class CircuitBreaker {
  private failures = 0;
  private openedAt = 0;
  private probing = false;
  private readonly now: () => number;

  constructor(private readonly options: CircuitBreakerOptions) {
    this.now = options.now ?? Date.now;
  }

  get state(): CircuitState {
    if (this.failures < this.options.failureThreshold)
      return CIRCUIT_STATE.CLOSED;
    return this.now() - this.openedAt >= this.options.openDurationMs
      ? CIRCUIT_STATE.HALF_OPEN
      : CIRCUIT_STATE.OPEN;
  }

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    const state = this.state;
    if (state === CIRCUIT_STATE.OPEN) throw new CircuitOpenError();
    if (state === CIRCUIT_STATE.HALF_OPEN) {
      if (this.probing) throw new CircuitOpenError();
      this.probing = true;
    }
    try {
      const result = await operation();
      this.failures = 0;
      return result;
    } catch (error) {
      this.failures++;
      if (this.failures >= this.options.failureThreshold)
        this.openedAt = this.now();
      throw error;
    } finally {
      if (state === CIRCUIT_STATE.HALF_OPEN) this.probing = false;
    }
  }
}
