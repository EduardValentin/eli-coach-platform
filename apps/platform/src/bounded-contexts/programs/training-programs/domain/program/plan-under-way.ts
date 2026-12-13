import { BlockWeeks } from "./block-weeks";
import { CalendarDay } from "./calendar-day";
import { PlanCalendar } from "./plan-calendar";
import type { Block } from "./program-content";
import type { BlockType } from "./vocabulary";

const DAYS_PER_WEEK = 7;

export type StartedPlan = { blocks: readonly Block[]; dayOne: CalendarDay };

type StartedStanding =
  | { status: "ended"; lastDay: CalendarDay }
  | { status: "current"; weeksRun: number };

export type BlockStanding =
  | StartedStanding
  | {
      status: "upcoming";
      firstDay: CalendarDay;
      lastDay: CalendarDay;
      landingWeek: number | null;
    };

export type PlaceRefusal =
  | {
      code: "started-block-missing";
      originId: string;
      place: number;
      type: BlockType;
    }
  | { code: "started-block-out-of-place"; blockId: string; place: number }
  | { code: "ended-block-length-changed"; blockId: string; weeks: number }
  | { code: "block-shorter-than-weeks-run"; blockId: string; weeksRun: number };

export type PublishedSpan = {
  place: number;
  firstDay: CalendarDay;
  weeks: number;
};

type StartedBlock = {
  published: Block;
  place: number;
  standing: StartedStanding;
};

export class PlanUnderWay {
  private constructor(
    private readonly published: StartedPlan,
    private readonly started: readonly StartedBlock[],
    private readonly today: CalendarDay,
  ) {}

  static on(published: StartedPlan, today: CalendarDay): PlanUnderWay {
    const calendar = PlanUnderWay.calendarOf(
      published.blocks,
      published.dayOne,
    );
    const started = published.blocks.flatMap((block, index) => {
      const standing = PlanUnderWay.startedStanding(calendar, index, today);

      return standing ? [{ published: block, place: index + 1, standing }] : [];
    });

    return new PlanUnderWay(published, started, today);
  }

  standingOf(draftBlocks: readonly Block[], index: number): BlockStanding {
    const block = draftBlocks[index];
    if (PlanUnderWay.firstWithOrigin(draftBlocks, block.originId) === block) {
      const started = this.startedOf(block);
      if (started) return started.standing;
    }
    const { firstDay, lastDay } = PlanUnderWay.calendarOf(
      draftBlocks,
      this.published.dayOne,
    ).blockSpan(index);
    const landed =
      firstDay.compareTo(this.today) <= 0 && this.today.compareTo(lastDay) <= 0;

    return {
      status: "upcoming",
      firstDay,
      lastDay,
      landingWeek: landed ? PlanUnderWay.weekOf(firstDay, this.today) : null,
    };
  }

  isStarted(block: Block): boolean {
    return this.startedOf(block) !== undefined;
  }

  firstFreePlace(draftBlocks: readonly Block[]): number {
    return draftBlocks.reduce(
      (free, _, index) =>
        this.standingOf(draftBlocks, index).status === "upcoming"
          ? free
          : index + 1,
      0,
    );
  }

  weeksFloorOf(block: Block): number | null {
    const standing = this.startedOf(block)?.standing;

    return standing?.status === "current" ? standing.weeksRun : null;
  }

  refusesDeloadFor(block: Block): boolean {
    return (this.weeksFloorOf(block) ?? 0) > 1;
  }

  currentBlockOf(draftBlocks: readonly Block[]): Block | null {
    const index = draftBlocks.findIndex(
      (_, candidate) =>
        this.standingOf(draftBlocks, candidate).status === "current",
    );

    return index < 0 ? null : draftBlocks[index];
  }

  publishedSpanOf(block: Block): PublishedSpan | null {
    const { blocks, dayOne } = this.published;
    const index = blocks.findIndex(
      (published) => published.originId === block.originId,
    );
    if (index < 0) return null;

    return {
      place: index + 1,
      firstDay: PlanUnderWay.calendarOf(blocks, dayOne).blockSpan(index)
        .firstDay,
      weeks: blocks[index].weeks,
    };
  }

  placeRefusalsOf(draftBlocks: readonly Block[]): PlaceRefusal[] {
    const held = this.started.flatMap(
      ({ published }) =>
        PlanUnderWay.firstWithOrigin(draftBlocks, published.originId) ?? [],
    );

    return this.started.flatMap(({ published, place, standing }) => {
      const block = PlanUnderWay.firstWithOrigin(
        draftBlocks,
        published.originId,
      );
      if (!block) {
        return [
          {
            code: "started-block-missing" as const,
            originId: published.originId,
            place,
            type: published.type,
          },
        ];
      }
      const refusals: PlaceRefusal[] = [];
      if (draftBlocks.indexOf(block) !== held.indexOf(block)) {
        refusals.push({
          code: "started-block-out-of-place",
          blockId: block.id,
          place,
        });
      }
      if (standing.status === "ended" && block.weeks !== published.weeks) {
        refusals.push({
          code: "ended-block-length-changed",
          blockId: block.id,
          weeks: published.weeks,
        });
      }
      if (standing.status === "current" && block.weeks < standing.weeksRun) {
        refusals.push({
          code: "block-shorter-than-weeks-run",
          blockId: block.id,
          weeksRun: standing.weeksRun,
        });
      }

      return refusals;
    });
  }

  restored(draftBlocks: readonly Block[]): Block[] {
    const judged = new Set<Block>();
    const startedBlocks = this.started.map(({ published, standing }) => {
      const block = PlanUnderWay.firstWithOrigin(
        draftBlocks,
        published.originId,
      );
      if (!block) return published;
      judged.add(block);
      const keepsDraftLength =
        standing.status === "current" && block.weeks >= standing.weeksRun;

      return PlanUnderWay.withLength(
        block,
        published,
        keepsDraftLength ? block.weeks : published.weeks,
      );
    });

    return [
      ...startedBlocks,
      ...draftBlocks.filter((block) => !judged.has(block)),
    ];
  }

  private startedOf(block: Block): StartedBlock | undefined {
    const counterpart = PlanUnderWay.firstWithOrigin(
      this.published.blocks,
      block.originId,
    );

    return this.started.find(({ published }) => published === counterpart);
  }

  private static calendarOf(
    blocks: readonly Block[],
    dayOne: CalendarDay,
  ): PlanCalendar {
    return PlanCalendar.of(
      dayOne,
      blocks.map((block) => block.weeks),
      null,
    );
  }

  private static startedStanding(
    calendar: PlanCalendar,
    index: number,
    today: CalendarDay,
  ): StartedStanding | null {
    const { firstDay, lastDay } = calendar.blockSpan(index);
    if (lastDay.compareTo(today) < 0) return { status: "ended", lastDay };
    if (firstDay.compareTo(today) > 0) return null;

    return {
      status: "current",
      weeksRun: PlanUnderWay.weekOf(firstDay, today),
    };
  }

  private static weekOf(firstDay: CalendarDay, day: CalendarDay): number {
    return Math.floor(firstDay.daysUntil(day) / DAYS_PER_WEEK) + 1;
  }

  private static firstWithOrigin(
    blocks: readonly Block[],
    originId: string,
  ): Block | undefined {
    return blocks.find((block) => block.originId === originId);
  }

  private static withLength(
    block: Block,
    published: Block,
    weeks: number,
  ): Block {
    if (block.weeks === weeks) return block;

    return BlockWeeks.isAllowed(block.type, weeks)
      ? { ...block, weeks }
      : { ...block, weeks, type: published.type };
  }
}
