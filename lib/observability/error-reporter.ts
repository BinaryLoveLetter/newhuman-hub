import * as Sentry from "@sentry/nextjs";
import { createLogger } from "./app-logger";

const log = createLogger("ErrorReporter");

export function reportApiError(error: unknown, context?: Record<string, unknown>) {
  log.error("API error", error, context);

  if (process.env.NODE_ENV === "production") {
    Sentry.withScope((scope) => {
      if (context) {
        scope.setExtras(context);
      }
      Sentry.captureException(error);
    });
  }
}

export function reportRejection(reason: unknown, context?: Record<string, unknown>) {
  log.error("Unhandled rejection", reason, context);

  if (process.env.NODE_ENV === "production") {
    Sentry.withScope((scope) => {
      if (context) {
        scope.setExtras(context);
      }
      Sentry.captureException(
        reason instanceof Error ? reason : new Error(String(reason)),
      );
    });
  }
}

export function setUserContext(userId: string, email?: string, username?: string) {
  Sentry.setUser({
    id: userId,
    email,
    username,
  });
}

export function clearUserContext() {
  Sentry.setUser(null);
}
