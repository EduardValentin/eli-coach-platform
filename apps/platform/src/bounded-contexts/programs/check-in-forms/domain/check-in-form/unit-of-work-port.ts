export interface UnitOfWorkPort {
  /** Runs the work so its records are written together or not at all. */
  run<T>(work: () => Promise<T>): Promise<T>;
}
