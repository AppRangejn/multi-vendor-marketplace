import type { Socket } from 'socket.io-client';

type Listener = (...args: unknown[]) => void;
type AckResponder = (event: string, payload: unknown) => unknown;

export class FakeSocket {
  connected = false;
  active = false;
  readonly emitted: { event: string; payload: unknown }[] = [];
  readonly listeners = new Map<string, Set<Listener>>();
  connectCalls = 0;
  respond: AckResponder;
  readonly auth: (cb: (data: object) => void) => void;

  constructor(
    auth: (cb: (data: object) => void) => void,
    respond: AckResponder,
  ) {
    this.auth = auth;
    this.respond = respond;
  }

  handshake(): object {
    let data: object = {};
    this.auth((value) => {
      data = value;
    });
    return data;
  }

  on(event: string, listener: Listener) {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener);
    return this;
  }

  removeAllListeners() {
    this.listeners.clear();
    return this;
  }

  connect() {
    this.connectCalls += 1;
    this.active = true;
    return this;
  }

  disconnect() {
    this.connected = false;
    this.active = false;
    return this;
  }

  emit(event: string, payload: unknown) {
    this.emitted.push({ event, payload });
    return this;
  }

  timeout() {
    return {
      emitWithAck: (event: string, payload: unknown) => {
        this.emitted.push({ event, payload });
        return Promise.resolve(this.respond(event, payload));
      },
    };
  }

  serverAccepts() {
    this.connected = true;
    this.fire('connect');
  }

  serverDrops(reason = 'transport close') {
    this.connected = false;
    this.fire('disconnect', reason);
  }

  serverRejects(code: string) {
    this.connected = false;
    this.active = false;
    this.fire(
      'connect_error',
      Object.assign(new Error('Unauthorized'), { data: { code } }),
    );
  }

  push(event: string, message: unknown) {
    this.fire(event, message);
  }

  sent(event: string) {
    return this.emitted
      .filter((entry) => entry.event === event)
      .map((entry) => entry.payload);
  }

  private fire(event: string, ...args: unknown[]) {
    for (const listener of [...(this.listeners.get(event) ?? [])])
      listener(...args);
  }

  asSocket(): Socket {
    return this as unknown as Socket;
  }
}
