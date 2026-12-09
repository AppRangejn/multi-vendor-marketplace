export const withCrossTabLock = <T>(
  name: string,
  task: () => Promise<T>,
): Promise<T> =>
  typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request(name, task)
    : task();
