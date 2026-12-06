export class WallClock {
  readonly now: Date = new Date();

  read(): Date {
    return new Date();
  }
}
