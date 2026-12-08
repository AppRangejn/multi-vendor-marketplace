import {
  CIRCUIT_STATE,
  CircuitBreaker,
  CircuitOpenError,
} from './circuit-breaker.js';

function setup() {
  let now = 0;
  const breaker = new CircuitBreaker({
    failureThreshold: 3,
    openDurationMs: 1000,
    now: () => now,
  });
  return { breaker, advance: (ms: number) => (now += ms) };
}

const fail = () => Promise.reject(new Error('down'));
const ok = () => Promise.resolve('ok');

describe('CircuitBreaker', () => {
  it('opens after the failure threshold and fails fast', async () => {
    const { breaker } = setup();
    for (let i = 0; i < 3; i++)
      await expect(breaker.execute(fail)).rejects.toThrow('down');
    expect(breaker.state).toBe(CIRCUIT_STATE.OPEN);

    const operation = vi.fn(ok);
    await expect(breaker.execute(operation)).rejects.toBeInstanceOf(
      CircuitOpenError,
    );
    expect(operation).not.toHaveBeenCalled();
  });

  it('resets the failure count after a success', async () => {
    const { breaker } = setup();
    await expect(breaker.execute(fail)).rejects.toThrow();
    await expect(breaker.execute(fail)).rejects.toThrow();
    await breaker.execute(ok);
    await expect(breaker.execute(fail)).rejects.toThrow();
    expect(breaker.state).toBe(CIRCUIT_STATE.CLOSED);
  });

  it('lets a single probe through after the open period and closes on success', async () => {
    const { breaker, advance } = setup();
    for (let i = 0; i < 3; i++)
      await expect(breaker.execute(fail)).rejects.toThrow();
    advance(1000);
    expect(breaker.state).toBe(CIRCUIT_STATE.HALF_OPEN);

    let release!: () => void;
    const probe = breaker.execute(
      () => new Promise<string>((resolve) => (release = () => resolve('ok'))),
    );
    await expect(breaker.execute(ok)).rejects.toBeInstanceOf(CircuitOpenError);
    release();
    await expect(probe).resolves.toBe('ok');
    expect(breaker.state).toBe(CIRCUIT_STATE.CLOSED);
  });

  it('reopens when the probe fails', async () => {
    const { breaker, advance } = setup();
    for (let i = 0; i < 3; i++)
      await expect(breaker.execute(fail)).rejects.toThrow();
    advance(1000);
    await expect(breaker.execute(fail)).rejects.toThrow('down');
    expect(breaker.state).toBe(CIRCUIT_STATE.OPEN);
  });
});
