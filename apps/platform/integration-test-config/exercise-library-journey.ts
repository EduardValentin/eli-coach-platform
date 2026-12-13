import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";

import {
  COACH_SESSION,
  type AccountSession,
  type PlatformRig,
} from "./platform-rig";

export const VISITOR = "visitor";

type Requester = AccountSession | typeof VISITOR;

export type ExerciseFields = {
  name: string;
  type: string;
  unit: string;
  perSide: boolean;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  equipment: string[];
  difficulty: string;
  pattern: string | null;
  role: string | null;
  tags: string[];
  cues: string;
};

export type ExerciseRow = Omit<ExerciseFields, "cues"> & {
  id: string;
  ownerSubjectId: string;
  formCues: string;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type UploadedVideo = { name: string; type: string; bytes: Uint8Array };

export type ExerciseVideoColumns = {
  videoId: string | null;
  videoFormat: string | null;
  videoSizeBytes: number | null;
};

export type ExerciseVideoFiles = { kept: string[]; incoming: string[] };

/** A library exercise with a stored video, as a client's player asks for it. */
export type PlayableExercise = { exerciseId: string; videoId: string };

const EXERCISES_API = "/api/coach/exercises";

export const LIBRARY_PAGE = "/coach/training";

const EXERCISE_ROW_SELECTION = `select exercises.id, exercises.name, exercises.form_cues as "formCues",
  exercises.type, exercises.unit, exercises.per_side as "perSide", exercises.difficulty,
  exercises.primary_muscles as "primaryMuscles", exercises.secondary_muscles as "secondaryMuscles",
  exercises.equipment, exercises.tags, exercises.movement_pattern as "pattern", exercises.role,
  exercises.archived_at as "archivedAt", exercises.created_at as "createdAt", exercises.updated_at as "updatedAt",
  owners.auth_subject_id as "ownerSubjectId"
  from app.exercises
  join app.accounts owners on owners.id = exercises.owner_account_id`;

export class ExerciseLibraryJourney {
  constructor(private readonly rig: PlatformRig) {}

  create(requester: Requester, fields: unknown): Promise<Response> {
    return this.send(requester, EXERCISES_API, this.writeOf("POST", fields));
  }

  async createAccepted(
    requester: AccountSession,
    fields: ExerciseFields,
  ): Promise<ExerciseRow> {
    const response = await this.create(requester, fields);

    if (response.status !== 200) {
      throw new Error(
        `Creating ${fields.name} answered ${response.status}: ${await response.text()}`,
      );
    }

    const [created] = await this.exerciseRowsNamed(
      requester,
      fields.name.trim(),
    );

    if (!created) {
      throw new Error(`${fields.name} was not stored.`);
    }

    return created;
  }

  edit(
    requester: Requester,
    exerciseId: string,
    fields: unknown,
  ): Promise<Response> {
    return this.send(
      requester,
      `${EXERCISES_API}/${exerciseId}`,
      this.writeOf("PUT", fields),
    );
  }

  archive(requester: Requester, exerciseId: string): Promise<Response> {
    return this.send(requester, `${EXERCISES_API}/${exerciseId}/archive`, {
      method: "POST",
    });
  }

  restore(requester: Requester, exerciseId: string): Promise<Response> {
    return this.send(requester, `${EXERCISES_API}/${exerciseId}/restore`, {
      method: "POST",
    });
  }

  remove(requester: Requester, exerciseId: string): Promise<Response> {
    return this.send(requester, `${EXERCISES_API}/${exerciseId}`, {
      method: "DELETE",
    });
  }

  createWithVideo(
    requester: Requester,
    fields: unknown,
    video: UploadedVideo,
  ): Promise<Response> {
    return this.send(
      requester,
      EXERCISES_API,
      this.uploadOf("POST", { fields, video }),
    );
  }

  editWithVideo(
    requester: Requester,
    exerciseId: string,
    upload: { fields: unknown; video: UploadedVideo },
  ): Promise<Response> {
    return this.send(
      requester,
      `${EXERCISES_API}/${exerciseId}`,
      this.uploadOf("PUT", upload),
    );
  }

  playVideo(
    requester: Requester,
    exerciseId: string,
    play: { videoId: string; range?: string },
  ): Promise<Response> {
    return this.send(
      requester,
      `/api/exercises/${exerciseId}/video/${play.videoId}`,
      { headers: play.range ? { Range: play.range } : {} },
    );
  }

  /** The coach's exercise of the fields, created with the video attached and stored. */
  async playableExercise(
    fields: ExerciseFields,
    video: UploadedVideo,
  ): Promise<PlayableExercise> {
    const response = await this.createWithVideo(
      COACH_SESSION,
      { ...fields, video: "attach" },
      video,
    );

    if (response.status !== 200) {
      throw new Error(
        `Creating ${fields.name} answered ${response.status}: ${await response.text()}`,
      );
    }

    const created = (await this.exerciseRows()).find(
      ({ name }) => name === fields.name,
    );

    if (!created) {
      throw new Error(`${fields.name} was not stored.`);
    }

    const { videoId } = await this.videoColumnsOf(created.id);

    if (!videoId) {
      throw new Error(`${fields.name} stored no video.`);
    }

    return { exerciseId: created.id, videoId };
  }

  async videoColumnsOf(exerciseId: string): Promise<ExerciseVideoColumns> {
    const [columns] =
      await this.rig.suite.postgres.queryRows<ExerciseVideoColumns>({
        sql: `select video_file_id as "videoId", video_format as "videoFormat", video_size_bytes as "videoSizeBytes"
        from app.exercises where id = $1`,
        values: [exerciseId],
      });

    if (!columns) {
      throw new Error(`Exercise ${exerciseId} is not stored.`);
    }

    return columns;
  }

  async videoFiles(): Promise<ExerciseVideoFiles> {
    const root = this.rig.suite.videoRoot();

    return {
      kept: await this.filesIn(join(root, "videos")),
      incoming: await this.filesIn(join(root, ".incoming")),
    };
  }

  async clearVideoFiles(): Promise<void> {
    const root = this.rig.suite.videoRoot();

    await rm(join(root, "videos"), { force: true, recursive: true });
    await rm(join(root, ".incoming"), { force: true, recursive: true });
  }

  keptVideoPath(videoId: string): string {
    return join(this.rig.suite.videoRoot(), "videos", videoId);
  }

  openLibrary(requester: Requester): Promise<Response> {
    return this.send(requester, LIBRARY_PAGE);
  }

  openArchivedLibrary(requester: Requester): Promise<Response> {
    return this.send(requester, `${LIBRARY_PAGE}?status=archived`);
  }

  openNewExercise(requester: Requester): Promise<Response> {
    return this.send(requester, `${LIBRARY_PAGE}/exercises/new`);
  }

  openExercise(requester: Requester, exerciseId: string): Promise<Response> {
    return this.send(requester, `${LIBRARY_PAGE}/exercises/${exerciseId}`);
  }

  exerciseRows(): Promise<ExerciseRow[]> {
    return this.rig.suite.postgres.queryRows<ExerciseRow>({
      sql: `${EXERCISE_ROW_SELECTION} order by lower(exercises.name), owners.auth_subject_id, exercises.id`,
      values: [],
    });
  }

  private exerciseRowsNamed(
    requester: AccountSession,
    name: string,
  ): Promise<ExerciseRow[]> {
    return this.rig.suite.postgres.queryRows<ExerciseRow>({
      sql: `${EXERCISE_ROW_SELECTION} where exercises.name = $1 and owners.auth_subject_id = $2`,
      values: [name, requester.subjectId],
    });
  }

  private writeOf(method: "POST" | "PUT", fields: unknown): RequestInit {
    return {
      body: typeof fields === "string" ? fields : JSON.stringify(fields),
      headers: { "Content-Type": "application/json" },
      method,
    };
  }

  private uploadOf(
    method: "POST" | "PUT",
    upload: { fields: unknown; video: UploadedVideo },
  ): RequestInit {
    const form = new FormData();
    form.set("exercise", JSON.stringify(upload.fields));
    form.set(
      "video",
      new File([new Uint8Array(upload.video.bytes)], upload.video.name, {
        type: upload.video.type,
      }),
    );

    return { body: form, method };
  }

  private async filesIn(folder: string): Promise<string[]> {
    try {
      return (await readdir(folder)).sort();
    } catch {
      return [];
    }
  }

  private send(
    requester: Requester,
    target: string,
    init: RequestInit = {},
  ): Promise<Response> {
    if (requester === VISITOR) {
      return this.rig.suite.request(
        new Request(this.rig.suite.url(target), init),
      );
    }

    return this.rig.requestAs(requester, target, init);
  }
}
