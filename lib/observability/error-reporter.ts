import * as Sentry from "@sentry/nextjs";

export function reportApiError(error: unknown, context?: Record<string, unknown>) {
  console.error("[API Error]", error);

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
  console.error("[Unhandled Rejection]", reason);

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