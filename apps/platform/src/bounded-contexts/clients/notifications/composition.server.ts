import type { DatabaseClient } from "~/shared/database";
import { createUnitOfWork } from "~/shared/database/index.server";
import type { ClientBellFacade } from "~/bounded-contexts/clients/public/client-bell-facade";
import type { CoachBellFacade } from "~/bounded-contexts/clients/public/coach-bell-facade";
import type { ClientReachPort } from "~/bounded-contexts/clients/clients/public";
import {
  MarkAllNotificationsReadUseCase,
  MarkNotificationReadUseCase,
  ReadNotificationBellUseCase,
  RecordClientNotificationUseCase,
  RecordCoachNotificationUseCase,
  type NotificationInboxPort,
} from "~/bounded-contexts/clients/notifications/domain/notification";
import type { ClockPort } from "~/bounded-contexts/clients/notifications/domain/clock-port";

import { NotificationBellController } from "~/bounded-contexts/clients/notifications/adapters/inbound/http/notification-bell-controller.server";
import { PostgresNotificationInboxRepository } from "~/bounded-contexts/clients/notifications/adapters/outbound/persistence/postgres-notification-inbox-repository.server";
import { ClientBellFacadeAdapter } from "~/bounded-contexts/clients/notifications/adapters/inbound/facades/client-bell-facade-adapter.server";
import { CoachBellFacadeAdapter } from "~/bounded-contexts/clients/notifications/adapters/inbound/facades/coach-bell-facade-adapter.server";
import { ClientsClientReachAdapter } from "~/bounded-contexts/clients/notifications/adapters/outbound/clients/clients-client-reach-adapter.server";
import type { NotificationsFeature } from "~/bounded-contexts/clients/notifications/adapters/inbound/http/context.server";
import type { LoggerPort } from "~/shared/logging/logger-port.server";
import { NotificationsIncidentsAdapter } from "~/bounded-contexts/clients/notifications/adapters/outbound/logging/notifications-incidents-adapter.server";

type NotificationInboxComposition = {
  facades: {
    clientBellFacade: ClientBellFacade;
    coachBellFacade: CoachBellFacade;
  };
  handles: { notificationInboxPort: NotificationInboxPort };
};

type NotificationsFeatureHandles = {
  clientReachPort: ClientReachPort;
  clockPort: ClockPort;
  notificationInboxPort: NotificationInboxPort;
  loggerPort: LoggerPort;
};

export function composeNotificationInbox(handles: {
  database: DatabaseClient;
}): NotificationInboxComposition {
  const notificationInboxPort = new PostgresNotificationInboxRepository({
    database: handles.database,
  });
  const unitOfWork = createUnitOfWork(handles.database);

  return {
    facades: {
      clientBellFacade: new ClientBellFacadeAdapter({
        recordClientNotificationUseCase: new RecordClientNotificationUseCase({
          notificationInboxPort,
        }),
        unitOfWork,
      }),
      coachBellFacade: new CoachBellFacadeAdapter({
        recordCoachNotificationUseCase: new RecordCoachNotificationUseCase({
          notificationInboxPort,
        }),
        unitOfWork,
      }),
    },
    handles: { notificationInboxPort },
  };
}

export function composeNotificationsFeature(
  handles: NotificationsFeatureHandles,
): NotificationsFeature {
  const notificationsIncidentsAdapter = new NotificationsIncidentsAdapter(
    handles.loggerPort,
  );
  const ports = {
    clientReachPort: new ClientsClientReachAdapter(handles.clientReachPort),
    clockPort: handles.clockPort,
    notificationInboxPort: handles.notificationInboxPort,
  };

  return {
    notificationBellController: new NotificationBellController({
      markAllNotificationsReadUseCase: new MarkAllNotificationsReadUseCase(
        ports,
      ),
      markNotificationReadUseCase: new MarkNotificationReadUseCase(ports),
      readNotificationBellUseCase: new ReadNotificationBellUseCase({
        ...ports,
        notificationIncidentsPort: notificationsIncidentsAdapter,
      }),
    }),
  };
}
