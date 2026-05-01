import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createLogger, LogLevel } from "../app-logger";

describe("AppLogger", () => {
  let consoleSpy: {
    debug: ReturnType<typeof vi.spyOn>;
    info: ReturnType<typeof vi.spyOn>;
    warn: ReturnType<typeof vi.spyOn>;
    error: ReturnType<typeof vi.spyOn>;
  };

  beforeEach(() => {
    consoleSpy = {
      debug: vi.spyOn(console, "debug").mockImplementation(() => {}),
      info: vi.spyOn(console, "info").mockImplementation(() => {}),
      warn: vi.spyOn(console, "warn").mockImplementation(() => {}),
      error: vi.spyOn(console, "error").mockImplementation(() => {}),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should log debug messages", () => {
    const logger = createLogger("Test", LogLevel.DEBUG);
    logger.debug("test message");
    expect(consoleSpy.debug).toHaveBeenCalled();
  });

  it("should log info messages", () => {
    const logger = createLogger("Test", LogLevel.DEBUG);
    logger.info("info message");
    expect(consoleSpy.info).toHaveBeenCalled();
  });

  it("should log warn messages", () => {
    const logger = createLogger("Test", LogLevel.DEBUG);
    logger.warn("warn message");
    expect(consoleSpy.warn).toHaveBeenCalled();
  });

  it("should log error messages", () => {
    const logger = createLogger("Test", LogLevel.DEBUG);
    logger.error("error message");
    expect(consoleSpy.error).toHaveBeenCalled();
  });

  it("should include context in log output", () => {
    const logger = createLogger("MyModule", LogLevel.DEBUG);
    logger.info("hello");
    const call = consoleSpy.info.mock.calls[0];
    expect(call[0]).toContain("MyModule");
  });

  it("should include data object when provided", () => {
    const logger = createLogger("Test", LogLevel.DEBUG);
    logger.info("with data", { key: "value" });
    const call = consoleSpy.info.mock.calls[0];
    expect(call[2]).toEqual({ key: "value" });
  });

  it("should include error object when provided", () => {
    const logger = createLogger("Test", LogLevel.DEBUG);
    const err = new Error("test error");
    logger.error("something failed", err);
    const call = consoleSpy.error.mock.calls[0];
    expect(call[2]).toBe(err);
  });

  it("should suppress debug when min level is INFO", () => {
    const logger = createLogger("Test", LogLevel.INFO);
    logger.debug("should not appear");
    expect(consoleSpy.debug).not.toHaveBeenCalled();
  });

  it("should suppress info when min level is WARN", () => {
    const logger = createLogger("Test", LogLevel.WARN);
    logger.info("should not appear");
    expect(consoleSpy.info).not.toHaveBeenCalled();
  });

  it("should suppress warn when min level is ERROR", () => {
    const logger = createLogger("Test", LogLevel.ERROR);
    logger.warn("should not appear");
    expect(consoleSpy.warn).not.toHaveBeenCalled();
  });

  it("should always log error regardless of level (except SILENT)", () => {
    const logger = createLogger("Test", LogLevel.ERROR);
    logger.error("critical issue");
    expect(consoleSpy.error).toHaveBeenCalled();
  });

  it("should create sub-context logger", () => {
    const logger = createLogger("Parent", LogLevel.DEBUG);
    const child = logger.withContext("Child");
    child.info("child message");
    const call = consoleSpy.info.mock.calls[0];
    expect(call[0]).toContain("Parent:Child");
  });

  it("should not log anything at SILENT level", () => {
    const logger = createLogger("Test", LogLevel.SILENT);
    logger.error("should not appear");
    expect(consoleSpy.error).not.toHaveBeenCalled();
  });
});
