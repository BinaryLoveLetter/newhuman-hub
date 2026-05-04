export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  SILENT = 4,
}

const LEVEL_LABELS: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: "DEBUG",
  [LogLevel.INFO]: "INFO",
  [LogLevel.WARN]: "WARN",
  [LogLevel.ERROR]: "ERROR",
  [LogLevel.SILENT]: "SILENT",
};

const LEVEL_COLORS: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: "\x1b[36m",
  [LogLevel.INFO]: "\x1b[32m",
  [LogLevel.WARN]: "\x1b[33m",
  [LogLevel.ERROR]: "\x1b[31m",
  [LogLevel.SILENT]: "",
};

const RESET = "\x1b[0m";

function getMinLevel(): LogLevel {
  if (typeof window !== "undefined") {
    return process.env.NODE_ENV === "production" ? LogLevel.WARN : LogLevel.DEBUG;
  }
  const envLevel = process.env.LOG_LEVEL?.toUpperCase();
  if (envLevel && envLevel in LogLevel) {
    return LogLevel[envLevel as keyof typeof LogLevel];
  }
  return process.env.NODE_ENV === "production" ? LogLevel.INFO : LogLevel.DEBUG;
}

class AppLogger {
  private context: string;
  private minLevel: LogLevel;

  constructor(context: string, minLevel?: LogLevel) {
    this.context = context;
    this.minLevel = minLevel ?? getMinLevel();
  }

  debug(message: string, data?: Record<string, unknown>): void {
    this.log(LogLevel.DEBUG, message, data);
  }

  info(message: string, data?: Record<string, unknown>): void {
    this.log(LogLevel.INFO, message, data);
  }

  warn(message: string, data?: Record<string, unknown>): void {
    this.log(LogLevel.WARN, message, data);
  }

  error(message: string, error?: unknown, data?: Record<string, unknown>): void {
    this.log(LogLevel.ERROR, message, data, error);
  }

  withContext(subContext: string): AppLogger {
    return new AppLogger(`${this.context}:${subContext}`, this.minLevel);
  }

  private log(
    level: LogLevel,
    message: string,
    data?: Record<string, unknown>,
    error?: unknown
  ): void {
    if (level < this.minLevel) return;

    const timestamp = new Date().toISOString();
    const label = LEVEL_LABELS[level];
    const prefix = typeof window === "undefined"
      ? `${LEVEL_COLORS[level]}[${timestamp}] [${label}] [${this.context}]${RESET}`
      : `[${label}] [${this.context}]`;

    const parts: unknown[] = [prefix, message];

    if (data && Object.keys(data).length > 0) {
      parts.push(data);
    }

    if (error !== undefined) {
      parts.push(error instanceof Error ? error : String(error));
    }

    /* eslint-disable no-console */
    switch (level) {
      case LogLevel.DEBUG:
        console.debug(...parts);
        break;
      case LogLevel.INFO:
        console.info(...parts);
        break;
      case LogLevel.WARN:
        console.warn(...parts);
        break;
      case LogLevel.ERROR:
        console.error(...parts);
        break;
    }
  }
}

export function createLogger(context: string, minLevel?: LogLevel): AppLogger {
  return new AppLogger(context, minLevel);
}
