export class WorkspaceTimeline<T> {
  private past: T[] = [];
  private present: T;
  private future: T[] = [];

  constructor(initial: T) {
    this.present = initial;
  }

  current(): T {
    return this.present;
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  push(next: T): T {
    if (JSON.stringify(next) === JSON.stringify(this.present)) {
      return this.present;
    }
    this.past.push(this.present);
    if (this.past.length > 40) this.past.shift();
    this.present = next;
    this.future = [];
    return this.present;
  }

  undo(): T {
    const prev = this.past.pop();
    if (prev === undefined) return this.present;
    this.future.push(this.present);
    this.present = prev;
    return this.present;
  }

  redo(): T {
    const next = this.future.pop();
    if (next === undefined) return this.present;
    this.past.push(this.present);
    this.present = next;
    return this.present;
  }
}
