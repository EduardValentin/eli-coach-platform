import type { DatabaseClient } from "~/shared/database";
import { createUnitOfWork } from "~/shared/database/index.server";
import {
  DiscardCheckInFormAttachmentFilesUseCase,
  DiscardUnrecordedCheckInFormAttachmentFileUseCase,
  KeepUnfinishedCheckInFormUseCase,
  ListOwnSentCheckInFormsUseCase,
  OpenCheckInFormAttachmentUseCase,
  ReadClientCheckInFormsUseCase,
  ReadClientLatestSentCheckInFormUseCase,
  ReadClientSentCheckInFormUseCase,
  ReadOwnCheckInFormUseCase,
  ReadOwnSentCheckInFormUseCase,
  ReadOwnUnfinishedCheckInFormUseCase,
  RecordCheckInFormAttachmentUseCase,
  RecordCheckInFormOpeningUseCase,
  RemoveCheckInFormAttachmentUseCase,
  RemoveExpiredAttachmentsUseCase,
  SendCheckInFormUseCase,
  StoreCheckInFormAttachmentFileUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { SaveFormDueNoticesUseCase } from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import { SaveFormRemindersUseCase } from "~/bounded-contexts/programs/check-in-forms/domain/form-reminder";
import { TellCoachFormSentUseCase } from "~/bounded-contexts/programs/check-in-forms/domain/form-sent-notice";
import { SendNoticeEmailsUseCase } from "~/bounded-contexts/programs/check-in-forms/domain/notice-email";
import type { ProductEmailPort } from "~/shared/email/index.server";
import type { LoggerPort } from "~/shared/logging/logger-port.server";
import {
  eachPassInTurn,
  type ScheduledWork,
} from "~/shared/runtime/scheduled-work.server";
import type { ClockPort } from "~/bounded-contexts/programs/check-in-forms/domain/clock-port";
import type { ClientBellFacade } from "~/bounded-contexts/clients/public/client-bell-facade";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";
import type { CoachBellFacade } from "~/bounded-contexts/clients/public/coach-bell-facade";
import type { WeeklyCheckInCallsFacade } from "~/bounded-contexts/clients/public/weekly-check-in-calls-facade";
import type { CoachingEndedFacade } from "~/bounded-contexts/sales/public/coaching-ended-facade";
import type { OpenSlotsFacade } from "~/bounded-contexts/scheduling/public/open-slots-facade";
import type { PublishedProgramFacade } from "~/bounded-contexts/programs/training-programs/public/published-program-facade";
import { createFileTypeReaderAdapter } from "~/shared/documents/create-file-type-reader-adapter.server";
import type { ClientMediaStoreConfig } from "~/shared/private-files/client-media-stores.server";

import { CheckInFormAttachmentsController } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/attachments/check-in-form-attachments-controller.server";

import { CoachCheckInFormsController } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/coach/coach-check-in-forms-controller.server";
import { OwnCheckInFormController } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/client/own-check-in-form-controller.server";
import { OwnSentCheckInFormsController } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/client/own-sent-check-in-forms-controller.server";
import type { CheckInFormsFeature } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/context.server";
import { ClientsClientContactAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clients/clients-client-contact-adapter.server";
import { ClientsClientNameAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clients/clients-client-name-adapter.server";
import { ClientsClientMomentsAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clients/clients-client-moments-adapter.server";
import { ClientsFormDueBellAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clients/clients-form-due-bell-adapter.server";
import { ClientsFormReminderBellAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clients/clients-form-reminder-bell-adapter.server";
import { ClientsFormSentBellAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clients/clients-form-sent-bell-adapter.server";
import { ClientsClientTimeZoneAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clients/clients-client-time-zone-adapter.server";
import { ClientsOwnClientAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clients/clients-own-client-adapter.server";
import { ClientsWeeklyCallsAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clients/clients-weekly-calls-adapter.server";
import {
  EmailNoticeAdapter,
  FORM_DUE_EMAIL,
  FORM_REMINDER_EMAIL,
} from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/email/email-notice-adapter.server";
import { EmailFormSentAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/email/email-form-sent-adapter.server";
import { CheckInFormsIncidentsAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/logging/check-in-forms-incidents-adapter.server";
import { SharpAttachmentContentsAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/files/sharp-attachment-contents-adapter.server";
import { WallClockZonedDaysAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/clock/wall-clock-zoned-days-adapter";
import { createCheckInFormAttachmentStoreAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/check-in-form-attachments/create-check-in-form-attachment-store-adapter.server";
import { PostgresCheckInFormAttachmentsRepository } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/check-in-form-attachments/postgres-check-in-form-attachments-repository.server";
import { PostgresCheckInFormsRepository } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/check-in-forms/postgres-check-in-forms-repository.server";
import { CheckInFormIdsAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/check-in-forms/check-in-form-ids-adapter.server";
import { PostgresFormDueNoticesRepository } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/form-due-notices/postgres-form-due-notices-repository.server";
import { PostgresFormRemindersRepository } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/form-reminders/postgres-form-reminders-repository.server";
import { PostgresUnfinishedCheckInFormsRepository } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/unfinished-check-in-forms/postgres-unfinished-check-in-forms-repository.server";
import { SchedulingCoachTimeZoneAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/scheduling/scheduling-coach-time-zone-adapter.server";
import { SalesCoachingEndedAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/sales/sales-coaching-ended-adapter.server";
import { TrainingProgramsPublishedProgramAdapter } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/training-programs/training-programs-published-program-adapter.server";

type CheckInFormsFeatureHandles = {
  appBasePath: string;
  clientBellFacade: ClientBellFacade;
  clientMediaConfig: ClientMediaStoreConfig;
  clientLookupFacade: Pick<
    ClientLookupFacade,
    "identityOf" | "reachOf" | "reachOfSubject"
  >;
  clockPort: ClockPort;
  coachBellFacade: CoachBellFacade;
  coachEmail: string;
  coachingEndedFacade: CoachingEndedFacade;
  contactEmail: string;
  database: DatabaseClient;
  loggerPort: LoggerPort;
  openSlotsFacade: Pick<OpenSlotsFacade, "coachWeek">;
  productEmailPort: ProductEmailPort;
  publicAppUrl: string;
  publishedProgramFacade: PublishedProgramFacade;
  weeklyCheckInCallsFacade: WeeklyCheckInCallsFacade;
};

export type CheckInFormsComposition = {
  feature: CheckInFormsFeature;
  scheduledWork: ScheduledWork[];
};

export function composeCheckInFormsFeature(
  handles: CheckInFormsFeatureHandles,
): CheckInFormsComposition {
  const postgresCheckInFormsRepository = new PostgresCheckInFormsRepository(
    handles.database,
  );
  const formReads = {
    ownClientPort: new ClientsOwnClientAdapter(handles.clientLookupFacade),
    publishedProgramPort: new TrainingProgramsPublishedProgramAdapter(
      handles.publishedProgramFacade,
    ),
    weeklyCallsPort: new ClientsWeeklyCallsAdapter(
      handles.weeklyCheckInCallsFacade,
    ),
    clockPort: handles.clockPort,
  };
  const formWrites = {
    coachingEndedPort: new SalesCoachingEndedAdapter(
      handles.coachingEndedFacade,
    ),
    checkInFormsPort: postgresCheckInFormsRepository,
    checkInFormIdsPort: new CheckInFormIdsAdapter(),
  };
  const clientTimeZonePort = new ClientsClientTimeZoneAdapter(
    handles.clientLookupFacade,
  );
  const zonedDaysPort = new WallClockZonedDaysAdapter();
  const unitOfWork = createUnitOfWork(handles.database);
  const unfinishedCheckInFormsPort =
    new PostgresUnfinishedCheckInFormsRepository(handles.database);
  const checkInFormAttachmentsPort =
    new PostgresCheckInFormAttachmentsRepository(handles.database);
  const checkInFormsIncidentsAdapter = new CheckInFormsIncidentsAdapter(
    handles.loggerPort,
  );
  const checkInFormAttachmentStorePort =
    createCheckInFormAttachmentStoreAdapter(handles.clientMediaConfig);
  const discardCheckInFormAttachmentFilesUseCase =
    new DiscardCheckInFormAttachmentFilesUseCase({
      checkInFormAttachmentStorePort,
    });
  const removeExpiredAttachmentsUseCase = new RemoveExpiredAttachmentsUseCase({
    checkInFormAttachmentsPort,
    checkInFormAttachmentStorePort,
    unfinishedCheckInFormsPort,
    clockPort: handles.clockPort,
  });
  const formDueNoticesPort = new PostgresFormDueNoticesRepository(
    handles.database,
  );
  const clientMomentsPort = new ClientsClientMomentsAdapter(
    handles.clientLookupFacade,
  );
  const saveFormDueNoticesUseCase = new SaveFormDueNoticesUseCase({
    publishedProgramPort: formReads.publishedProgramPort,
    clientMomentsPort,
    checkInFormsPort: postgresCheckInFormsRepository,
    coachingEndedPort: formWrites.coachingEndedPort,
    weeklyCallsPort: formReads.weeklyCallsPort,
    formDueNoticesPort,
    formDueBellPort: new ClientsFormDueBellAdapter(handles.clientBellFacade),
    formDueNoticeIncidentsPort: checkInFormsIncidentsAdapter,
    clockPort: handles.clockPort,
    unitOfWork,
  });
  const formRemindersPort = new PostgresFormRemindersRepository(
    handles.database,
  );
  const saveFormRemindersUseCase = new SaveFormRemindersUseCase({
    publishedProgramPort: formReads.publishedProgramPort,
    clientMomentsPort,
    checkInFormsPort: postgresCheckInFormsRepository,
    coachingEndedPort: formWrites.coachingEndedPort,
    formDueNoticesPort,
    formRemindersPort,
    formReminderBellPort: new ClientsFormReminderBellAdapter(
      handles.clientBellFacade,
    ),
    formReminderIncidentsPort: checkInFormsIncidentsAdapter,
    clockPort: handles.clockPort,
    unitOfWork,
  });
  const noticeEmailOptions = {
    appBasePath: handles.appBasePath,
    contactEmail: handles.contactEmail,
    publicAppUrl: handles.publicAppUrl,
  };
  const noticeEmailSending = {
    clientContactPort: new ClientsClientContactAdapter(
      handles.clientLookupFacade,
    ),
    clientMomentsPort,
    checkInFormsPort: postgresCheckInFormsRepository,
    coachingEndedPort: formWrites.coachingEndedPort,
    clockPort: handles.clockPort,
  };
  const sendFormDueEmailsUseCase = new SendNoticeEmailsUseCase({
    ...noticeEmailSending,
    noticeEmailsPort: formDueNoticesPort,
    noticeEmailDeliveryPort: new EmailNoticeAdapter(
      handles.productEmailPort,
      noticeEmailOptions,
      FORM_DUE_EMAIL,
    ),
    noticeEmailIncidentsPort:
      checkInFormsIncidentsAdapter.formDueEmailIncidents,
  });
  const sendReminderEmailsUseCase = new SendNoticeEmailsUseCase({
    ...noticeEmailSending,
    noticeEmailsPort: formRemindersPort,
    noticeEmailDeliveryPort: new EmailNoticeAdapter(
      handles.productEmailPort,
      noticeEmailOptions,
      FORM_REMINDER_EMAIL,
    ),
    noticeEmailIncidentsPort:
      checkInFormsIncidentsAdapter.reminderEmailIncidents,
  });

  const feature: CheckInFormsFeature = {
    checkInFormAttachmentsController: new CheckInFormAttachmentsController({
      storeCheckInFormAttachmentFileUseCase:
        new StoreCheckInFormAttachmentFileUseCase({
          ownClientPort: formReads.ownClientPort,
          attachmentContentsPort: new SharpAttachmentContentsAdapter(
            createFileTypeReaderAdapter(),
          ),
          checkInFormAttachmentStorePort,
          checkInFormAttachmentsPort,
          attachmentIncidentsPort: checkInFormsIncidentsAdapter,
          clockPort: handles.clockPort,
        }),
      recordCheckInFormAttachmentUseCase:
        new RecordCheckInFormAttachmentUseCase({
          ...formReads,
          ...formWrites,
          unfinishedCheckInFormsPort,
          checkInFormAttachmentsPort,
        }),
      openCheckInFormAttachmentUseCase: new OpenCheckInFormAttachmentUseCase({
        ownClientPort: formReads.ownClientPort,
        checkInFormAttachmentsPort,
        checkInFormAttachmentStorePort,
        attachmentIncidentsPort: checkInFormsIncidentsAdapter,
        clockPort: handles.clockPort,
      }),
      removeCheckInFormAttachmentUseCase:
        new RemoveCheckInFormAttachmentUseCase({
          ownClientPort: formReads.ownClientPort,
          checkInFormsPort: formWrites.checkInFormsPort,
          unfinishedCheckInFormsPort,
          checkInFormAttachmentsPort,
          attachmentIncidentsPort: checkInFormsIncidentsAdapter,
          clockPort: handles.clockPort,
        }),
      discardCheckInFormAttachmentFilesUseCase,
      discardUnrecordedCheckInFormAttachmentFileUseCase:
        new DiscardUnrecordedCheckInFormAttachmentFileUseCase({
          checkInFormAttachmentsPort,
          checkInFormAttachmentStorePort,
        }),
      unitOfWork,
    }),
    coachCheckInFormsController: new CoachCheckInFormsController({
      readClientCheckInFormsUseCase: new ReadClientCheckInFormsUseCase({
        ...formReads,
        clientTimeZonePort,
        coachingEndedPort: formWrites.coachingEndedPort,
        checkInFormsPort: postgresCheckInFormsRepository,
        zonedDaysPort,
      }),
      readClientLatestSentCheckInFormUseCase:
        new ReadClientLatestSentCheckInFormUseCase({
          clientTimeZonePort,
          checkInFormsPort: postgresCheckInFormsRepository,
          checkInFormAttachmentsPort,
        }),
      readClientSentCheckInFormUseCase: new ReadClientSentCheckInFormUseCase({
        checkInFormsPort: postgresCheckInFormsRepository,
        checkInFormAttachmentsPort,
      }),
      recordCheckInFormOpeningUseCase: new RecordCheckInFormOpeningUseCase({
        checkInFormsPort: postgresCheckInFormsRepository,
        formIncidentsPort: checkInFormsIncidentsAdapter,
        clockPort: handles.clockPort,
      }),
    }),
    ownCheckInFormController: new OwnCheckInFormController({
      readOwnCheckInFormUseCase: new ReadOwnCheckInFormUseCase({
        ...formReads,
        checkInFormsPort: postgresCheckInFormsRepository,
      }),
      readOwnUnfinishedCheckInFormUseCase:
        new ReadOwnUnfinishedCheckInFormUseCase({
          checkInFormIdsPort: formWrites.checkInFormIdsPort,
          unfinishedCheckInFormsPort,
          checkInFormAttachmentsPort,
        }),
      sendCheckInFormUseCase: new SendCheckInFormUseCase({
        ...formReads,
        ...formWrites,
        zonedDaysPort,
        checkInFormAttachmentsPort,
        checkInFormAttachmentStorePort,
        unfinishedCheckInFormsPort,
      }),
      keepUnfinishedCheckInFormUseCase: new KeepUnfinishedCheckInFormUseCase({
        ...formReads,
        ...formWrites,
        unfinishedCheckInFormsPort,
        checkInFormAttachmentsPort,
      }),
      discardCheckInFormAttachmentFilesUseCase,
      tellCoachFormSentUseCase: new TellCoachFormSentUseCase({
        clientNamePort: new ClientsClientNameAdapter(
          handles.clientLookupFacade,
        ),
        coachTimeZonePort: new SchedulingCoachTimeZoneAdapter(
          handles.openSlotsFacade,
        ),
        formSentEmailPort: new EmailFormSentAdapter(handles.productEmailPort, {
          appBasePath: handles.appBasePath,
          coachEmail: handles.coachEmail,
          publicAppUrl: handles.publicAppUrl,
        }),
        formSentBellPort: new ClientsFormSentBellAdapter(
          handles.coachBellFacade,
        ),
        formSentNoticeIncidentsPort: checkInFormsIncidentsAdapter,
      }),
      unitOfWork,
    }),
    ownSentCheckInFormsController: new OwnSentCheckInFormsController({
      listOwnSentCheckInFormsUseCase: new ListOwnSentCheckInFormsUseCase({
        ownClientPort: formReads.ownClientPort,
        checkInFormsPort: postgresCheckInFormsRepository,
      }),
      readOwnSentCheckInFormUseCase: new ReadOwnSentCheckInFormUseCase({
        ownClientPort: formReads.ownClientPort,
        checkInFormsPort: postgresCheckInFormsRepository,
        checkInFormAttachmentsPort,
        formIncidentsPort: checkInFormsIncidentsAdapter,
      }),
    }),
  };

  return {
    feature,
    scheduledWork: [
      {
        name: "check-in-form-attachments-clean-up",
        firstRunAfterMs: 30_000,
        everyMs: 30 * 60 * 1000,
        run: () => removeExpiredAttachmentsUseCase.execute(),
      },
      {
        name: "check-in-form-due-notices",
        firstRunAfterMs: 30_000,
        everyMs: 5 * 60 * 1000,
        run: eachPassInTurn(
          async () => ({
            itemsFailed: (await saveFormDueNoticesUseCase.execute())
              .noticesNotSaved,
          }),
          async () => ({
            itemsFailed: (await saveFormRemindersUseCase.execute())
              .remindersNotSaved,
          }),
          () => sendFormDueEmailsUseCase.execute(),
          () => sendReminderEmailsUseCase.execute(),
        ),
      },
    ],
  };
}
