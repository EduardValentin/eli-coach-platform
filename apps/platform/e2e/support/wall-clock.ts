export class WallClock {
  readonly testStartedAt: Date = new Date();

  read(): Date {
    return new Date();
  }
}
