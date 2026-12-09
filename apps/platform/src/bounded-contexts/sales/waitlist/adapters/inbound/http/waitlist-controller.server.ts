import {
  type WaitlistJoinErrorCode,
  waitlistJoinErrorSchema,
  waitlistJoinRequestSchema,
  waitlistJoinSuccessSchema,
  waitlistSchema,
  type Waitlist,
} from "~/bounded-contexts/sales/waitlist/public/waitlist";
import {
  type BotVerifierPort,
  resolveRequestRemoteIp,
} from "~/shared/submission-checks/bot-detection/index.server";
import type {
  ConfirmWaitlistEntryUseCase,
  GetWaitlistUseCase,
  JoinWaitlistResult,
  JoinWaitlistUseCase,
  ResolveConfirmationLinkUseCase,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import {
  waitlistConfirmationErrorSchema,
  waitlistConfirmationRequestSchema,
  waitlistConfirmationResolutionSchema,
  waitlistConfirmationSchema,
} from "~/bounded-contexts/sales/waitlist/public/waitlist-confirmation";
import { createHash } from "node:crypto";
import {
  TURNSTILE_RESPONSE_FIELD,
  WAITLIST_TURNSTILE_ACTION,
} from "~/shared/submission-checks/bot-detection";
import {
  createBadRequestResponse,
  HttpJsonError,
  readJsonRequestBody,
} from "~/shared/http/index.server";

type JoinRequestValidationError = {
  issues: readonly { code: string }[];
};

const WAITLIST_ERROR_MESSAGE = "Unable to process waitlist signup.";
const CONFIRMATION_ERROR_MESSAGE = "Unable to process the confirmation link.";
const CONFIRMATION_REQUEST_MAX_BYTES = 1024;
const UNCACHED_HEADERS = { "Cache-Control": "no-store" };

type WaitlistControllerOptions = {
  botVerifierPort: BotVerifierPort;
  confirmWaitlistEntryUseCase: ConfirmWaitlistEntryUseCase;
  getWaitlistUseCase: GetWaitlistUseCase;
  joinWaitlistUseCase: JoinWaitlistUseCase;
  resolveConfirmationLinkUseCase: ResolveConfirmationLinkUseCase;
};

export class WaitlistController {
  constructor(private readonly options: WaitlistControllerOptions) {}

  async getWaitlist(): Promise<Waitlist> {
    return waitlistSchema.parse(
      await this.options.getWaitlistUseCase.execute(),
    );
  }

  async join(request: Request): Promise<Response> {
    const formData = await request.formData();
    const requestBody = waitlistJoinRequestSchema.safeParse({
      email: formData.get("email"),
    });

    if (!requestBody.success) {
      throwJoinValidationError(requestBody.error);
    }

    await verifyWaitlistSignup({
      botVerifierPort: this.options.botVerifierPort,
      formData,
      request,
    });

    const result = await joinWaitlistSafely(
      this.options.joinWaitlistUseCase,
      requestBody.data.email,
    );

    if (result.status === "subaddress_refused") {
      throwSubaddressRefusedError();
    }

    return createJoinResponse({
      email: requestBody.data.email,
      result,
    });
  }

  async resolveConfirmationLink(request: Request): Promise<Response> {
    const token = await readConfirmationToken(request);

    if (token === null) {
      return createBadRequestResponse(
        "The confirmation link could not be read.",
      );
    }

    const resolution = await runConfirmationSafely(() =>
      this.options.resolveConfirmationLinkUseCase.execute(token),
    );

    return Response.json(
      waitlistConfirmationResolutionSchema.parse(resolution),
      {
        headers: UNCACHED_HEADERS,
      },
    );
  }

  async confirm(request: Request): Promise<Response> {
    const token = await readConfirmationToken(request);

    if (token === null) {
      return createBadRequestResponse(
        "The confirmation link could not be read.",
      );
    }

    const confirmation = await runConfirmationSafely(() =>
      this.options.confirmWaitlistEntryUseCase.execute(token),
    );

    return Response.json(waitlistConfirmationSchema.parse(confirmation), {
      headers: UNCACHED_HEADERS,
    });
  }
}

async function readConfirmationToken(request: Request): Promise<string | null> {
  const submission = waitlistConfirmationRequestSchema.safeParse(
    await readJsonRequestBody(request, {
      maxBytes: CONFIRMATION_REQUEST_MAX_BYTES,
    }),
  );

  return submission.success ? submission.data.token : null;
}

async function runConfirmationSafely<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch {
    console.error("Waitlist confirmation link failed.", {
      errorCategory: "waitlist_confirmation_link_failure",
    });
    throw new HttpJsonError({
      body: waitlistConfirmationErrorSchema.parse({
        error: { code: "server_error", message: CONFIRMATION_ERROR_MESSAGE },
      }),
      headers: UNCACHED_HEADERS,
      status: 500,
    });
  }
}

async function verifyWaitlistSignup(options: {
  botVerifierPort: BotVerifierPort;
  formData: FormData;
  request: Request;
}): Promise<void> {
  const result = await options.botVerifierPort.verifySubmission({
    action: WAITLIST_TURNSTILE_ACTION,
    remoteIp: resolveRequestRemoteIp(options.request),
    token: resolveTurnstileToken(options.formData),
  });

  if (result.status === "unavailable") {
    throwJoinServerError();
  }

  if (result.status === "rejected") {
    throwBotVerificationError();
  }
}

function resolveTurnstileToken(formData: FormData): string | null {
  const token = formData.get(TURNSTILE_RESPONSE_FIELD);

  return typeof token === "string" && token.trim() ? token : null;
}

async function joinWaitlistSafely(
  joinWaitlistUseCase: JoinWaitlistUseCase,
  email: string,
): Promise<JoinWaitlistResult> {
  try {
    return await joinWaitlistUseCase.execute({ email });
  } catch {
    console.error("Waitlist signup failed.", {
      errorCategory: "waitlist_join_failure",
    });
    throwJoinServerError();
  }
}

function throwJoinValidationError(error: JoinRequestValidationError): never {
  const code = resolveJoinValidationErrorCode(error);

  throw new HttpJsonError({
    body: createJoinErrorResponseBody(code),
    status: 400,
  });
}

function throwJoinServerError(): never {
  throw new HttpJsonError({
    body: createJoinErrorResponseBody("server_error"),
    status: 500,
  });
}

function throwSubaddressRefusedError(): never {
  throw new HttpJsonError({
    body: createJoinErrorResponseBody("email_subaddress_refused"),
    status: 400,
  });
}

function throwBotVerificationError(): never {
  throw new HttpJsonError({
    body: createJoinErrorResponseBody("bot_verification_failed"),
    status: 400,
  });
}

function createJoinResponse(options: {
  email: string;
  result: JoinWaitlistResult;
}): Response {
  const { email, result } = options;

  if (result.status === "already_registered") {
    console.warn("Duplicate waitlist signup suppressed.", {
      emailHash: hashWaitlistEmail(email),
    });
  }

  return createJoinSuccessResponse();
}

function createJoinSuccessResponse(): Response {
  return Response.json(waitlistJoinSuccessSchema.parse({ success: true }), {
    status: 201,
  });
}

function createJoinErrorResponseBody(code: WaitlistJoinErrorCode) {
  return waitlistJoinErrorSchema.parse({
    success: false,
    error: {
      code,
      message: WAITLIST_ERROR_MESSAGE,
    },
  });
}

function resolveJoinValidationErrorCode(
  error: JoinRequestValidationError,
): "email_too_long" | "invalid_email" {
  const hasLengthError = error.issues.some((issue) => issue.code === "too_big");

  return hasLengthError ? "email_too_long" : "invalid_email";
}

function hashWaitlistEmail(email: string): string {
  return createHash("sha256").update(email).digest("hex");
}
