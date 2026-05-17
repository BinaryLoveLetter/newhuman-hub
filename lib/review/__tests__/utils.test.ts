import { describe, it, expect } from "vitest";
import { getLatestReviewMap } from "../utils";
import type { AgentReviewRow } from "@/lib/connector/types";

function makeReview(overrides: Partial<AgentReviewRow> = {}): AgentReviewRow {
  return {
    id: "rev-1",
    agent_id: "agent-1",
    reviewer_type: "system",
    reviewer_id: null,
    overall_score: 80,
    code_quality_score: 20,
    functionality_score: 20,
    security_score: 20,
    community_score: 20,
    checks: {},
    suggestions: [],
    report: "",
    passed: true,
    version: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("getLatestReviewMap", () => {
  it("returns empty map for empty input", () => {
    expect(getLatestReviewMap([])).toEqual({});
  });

  it("returns correct score for single review", () => {
    const reviews = [makeReview({ agent_id: "a1", overall_score: 85 })];
    expect(getLatestReviewMap(reviews)).toEqual({
      a1: { score: 85, passed: true },
    });
  });

  it("returns latest review per agent (first wins when pre-sorted DESC)", () => {
    const reviews = [
      makeReview({ agent_id: "a1", overall_score: 90, created_at: "2026-02-01T00:00:00Z" }),
      makeReview({ agent_id: "a1", overall_score: 50, created_at: "2026-01-01T00:00:00Z" }),
    ];
    expect(getLatestReviewMap(reviews)).toEqual({
      a1: { score: 90, passed: true },
    });
  });

  it("handles multiple agents", () => {
    const reviews = [
      makeReview({ agent_id: "a1", overall_score: 95 }),
      makeReview({ agent_id: "a2", overall_score: 30, passed: false }),
      makeReview({ agent_id: "a3", overall_score: 65 }),
    ];
    expect(getLatestReviewMap(reviews)).toEqual({
      a1: { score: 95, passed: true },
      a2: { score: 30, passed: false },
      a3: { score: 65, passed: true },
    });
  });
});
