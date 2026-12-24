import type { NoticeEmail } from "../notice-email";

export type FormDueNotice = NoticeEmail & { noticedAt: Date };
