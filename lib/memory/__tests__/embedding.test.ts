import { describe, it, expect } from "vitest";
import { estimateTokens, chunkText } from "../embedding";

describe("estimateTokens", () => {
  it("should estimate tokens based on character length", () => {
    expect(estimateTokens("hello")).toBe(8);
    expect(estimateTokens("你好世界")).toBe(6);
  });

  it("should handle empty string", () => {
    expect(estimateTokens("")).toBe(0);
  });
});

describe("chunkText", () => {
  it("should return single chunk for short text", () => {
    const chunks = chunkText("Hello world", 500);
    expect(chunks.length).toBe(1);
    expect(chunks[0]).toBe("Hello world");
  });

  it("should split on paragraph boundaries", () => {
    const text = "First paragraph\n\nSecond paragraph\n\nThird paragraph";
    const chunks = chunkText(text, 10);
    expect(chunks.length).toBeGreaterThan(1);
  });

  it("should handle empty text", () => {
    const chunks = chunkText("", 500);
    expect(chunks.length).toBe(0);
  });

  it("should trim whitespace from chunks", () => {
    const chunks = chunkText("  hello  ", 500);
    expect(chunks[0]).toBe("hello");
  });
});
