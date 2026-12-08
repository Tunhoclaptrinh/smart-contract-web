type EventHandler<T = unknown> = (data: T) => void;
class EventEmitter {
  // Event names are dynamic and carry heterogeneous payloads. The internal registry erases
  // payload types; on/off/emit retain the caller's generic contract at the public boundary.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Internal heterogeneous callback registry; public methods retain typed payloads.
  private events: Map<string, Set<EventHandler<any>>> = new Map();
  on<T = unknown>(event: string, handler: EventHandler<T>): () => void {
    if (!this.events.has(event)) {
      this.events.set(event, new Set());
    }
    this.events.get(event)!.add(handler);
    return () => {
      this.off(event, handler);
    };
  }
  off<T = unknown>(event: string, handler: EventHandler<T>): void {
    const handlers = this.events.get(event);
    if (handlers) {
      handlers.delete(handler);
      if (handlers.size === 0) {
        this.events.delete(event);
      }
    }
  }
  emit<T = unknown>(event: string, data?: T): void {
    const handlers = this.events.get(event);
    if (handlers) {
      handlers.forEach((handler) => {
        try {
          handler(data);
        } catch (err) {
          console.error(`[EventBus Error] Event "${event}":`, err);
        }
      });
    }
  }
  clear(): void {
    this.events.clear();
  }
}
export const eventBus = new EventEmitter();
