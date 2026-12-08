export class MessageFilter {
  private readonly seen = new Set<string>();
  private readonly versions = new Map<string, number>();

  private readonly capacity: number;

  constructor(capacity: number) {
    this.capacity = capacity;
  }

  isFresh(id: string): boolean {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    if (this.seen.size > this.capacity) {
      this.seen.delete(this.seen.values().next().value as string);
    }
    return true;
  }

  advance(key: string, version: number, { inclusive = false } = {}): boolean {
    const current = this.versions.get(key);
    if (
      current !== undefined &&
      (inclusive ? version < current : version <= current)
    ) {
      return false;
    }
    this.versions.set(key, version);
    return true;
  }

  forget(key: string): void {
    this.versions.delete(key);
  }
}
