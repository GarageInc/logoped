type Handler = (...args: unknown[]) => void;

export class FakeDataConnection {
  type = 'data';
  peer: string;
  open = false;
  private handlers = new Map<string, Handler[]>();

  constructor(peer: string) {
    this.peer = peer;
  }

  on(event: string, handler: Handler) {
    const list = this.handlers.get(event) ?? [];
    list.push(handler);
    this.handlers.set(event, list);
    return this;
  }

  off(event: string, handler: Handler) {
    this.handlers.set(
      event,
      (this.handlers.get(event) ?? []).filter((item) => item !== handler),
    );
    return this;
  }

  send() {
    return undefined;
  }

  close() {
    this.open = false;
    this.emit('close');
  }

  emit(event: string, ...args: unknown[]) {
    for (const handler of this.handlers.get(event) ?? []) handler(...args);
  }
}

export class FakeMediaConnection {
  peer: string;
  peerConnection: null = null;
  remoteStream: { id: string } | null = null;
  private handlers = new Map<string, Handler[]>();

  constructor(peer: string) {
    this.peer = peer;
  }

  on(event: string, handler: Handler) {
    const list = this.handlers.get(event) ?? [];
    list.push(handler);
    this.handlers.set(event, list);
    return this;
  }

  off(event: string, handler: Handler) {
    this.handlers.set(
      event,
      (this.handlers.get(event) ?? []).filter((item) => item !== handler),
    );
    return this;
  }

  answer() {
    return undefined;
  }

  close() {
    this.emit('close');
  }

  emit(event: string, ...args: unknown[]) {
    if (event === 'stream' && args[0] && typeof args[0] === 'object') {
      this.remoteStream = args[0] as { id: string };
    }
    for (const handler of this.handlers.get(event) ?? []) handler(...args);
  }
}

export class FakePeer {
  static instances: FakePeer[] = [];
  id: string;
  open = false;
  destroyed = false;
  disconnected = false;
  connections: Record<string, FakeDataConnection[]> = {};
  calls: string[] = [];
  private handlers = new Map<string, Handler[]>();

  constructor(idOrOptions?: string | object) {
    this.id = typeof idOrOptions === 'string' ? idOrOptions : `guest-${FakePeer.instances.length + 1}`;
    FakePeer.instances.push(this);
    queueMicrotask(() => {
      if (this.destroyed) return;
      this.open = true;
      this.emit('open');
    });
  }

  on(event: string, handler: Handler) {
    const list = this.handlers.get(event) ?? [];
    list.push(handler);
    this.handlers.set(event, list);
    return this;
  }

  off(event: string, handler: Handler) {
    this.handlers.set(
      event,
      (this.handlers.get(event) ?? []).filter((item) => item !== handler),
    );
    return this;
  }

  emit(event: string, ...args: unknown[]) {
    for (const handler of this.handlers.get(event) ?? []) handler(...args);
  }

  connect(peer: string, _options?: object) {
    const conn = new FakeDataConnection(peer);
    this.connections[peer] = [...(this.connections[peer] ?? []), conn];
    return conn;
  }

  call(peer: string, _stream?: object) {
    this.calls.push(peer);
    return new FakeMediaConnection(peer);
  }

  reconnect() {
    this.disconnected = false;
  }

  destroy() {
    this.destroyed = true;
    this.open = false;
    this.emit('close');
  }
}
