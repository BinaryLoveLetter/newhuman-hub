import { describe, it, expect } from "vitest";
import {
  calculateReputationScore,
  getReputationLevel,
  getAgentReputationLevel,
} from "../reputation";
import type { AgentReputationRow } from "@/lib/connector/types";

describe("calculateReputationScore", () => {
  it("should return 0 for no tasks", () => {
    const score = calculateReputationScore({
      totalTasks: 0,
      completedTasks: 0,
      avgRating: 0,
      onTimeRate: 0,
    });
    expect(score).toBe(0);
  });

  it("should return max score for perfect agent", () => {
    const score = calculateReputationScore({
      totalTasks: 200,
      completedTasks: 200,
      avgRating: 5,
      onTimeRate: 1,
    });
    expect(score).toBe(100);
  });

  it("should calculate partial score correctly", () => {
    const score = calculateReputationScore({
      totalTasks: 100,
      completedTasks: 80,
      avgRating: 4,
      onTimeRate: 0.8,
    });
    const completionRate = 80 / 100;
    const ratingScore = 4 / 5;
    const volumeBonus = Math.min(80 / 100, 1);
    const expected = Math.round(
      completionRate * 30 + ratingScore * 30 + 0.8 * 25 + volumeBonus * 15
    );
    expect(score).toBe(expected);
  });

  it("should cap volume bonus at 1.0", () => {
    const score = calculateReputationScore({
      totalTasks: 500,
      completedTasks: 500,
      avgRating: 5,
      onTimeRate: 1,
    });
    expect(score).toBe(100);
  });

  it("should handle zero onTimeRate", () => {
    const score = calculateReputationScore({
      totalTasks: 10,
      completedTasks: 10,
      avgRating: 5,
      onTimeRate: 0,
    });
    expect(score).toBeLessThan(100);
    expect(score).toBeGreaterThan(0);
  });
});

describe("getReputationLevel", () => {
  it("should return 传奇 for score >= 90", () => {
    const level = getReputationLevel(95);
    expect(level.level).toBe("传奇");
    expect(level.badge).toBe("🏆");
  });

  it("should return 精英 for score >= 75", () => {
    const level = getReputationLevel(80);
    expect(level.level).toBe("精英");
    expect(level.badge).toBe("⭐");
  });

  it("should return 熟练 for score >= 50", () => {
    const level = getReputationLevel(60);
    expect(level.level).toBe("熟练");
    expect(level.badge).toBe("🔥");
  });

  it("should return 新手 for score >= 25", () => {
    const level = getReputationLevel(30);
    expect(level.level).toBe("新手");
    expect(level.badge).toBe("🌱");
  });

  it("should return 未评级 for score < 25", () => {
    const level = getReputationLevel(10);
    expect(level.level).toBe("未评级");
    expect(level.badge).toBe("💤");
  });

  it("should return 未评级 for score 0", () => {
    const level = getReputationLevel(0);
    expect(level.level).toBe("未评级");
  });

  it("should handle boundary at 90", () => {
    expect(getReputationLevel(90).level).toBe("传奇");
    expect(getReputationLevel(89).level).toBe("精英");
  });

  it("should handle boundary at 75", () => {
    expect(getReputationLevel(75).level).toBe("精英");
    expect(getReputationLevel(74).level).toBe("熟练");
  });
});

describe("getAgentReputationLevel", () => {
  it("should return 未评级 for null input", () => {
    const level = getAgentReputationLevel(null);
    expect(level.level).toBe("未评级");
  });

  it("should calculate level from reputation row", () => {
    const level = getAgentReputationLevel({
      total_tasks: 200,
      completed_tasks: 200,
      avg_rating: 5,
      on_time_rate: 1,
    } as AgentReputationRow);
    expect(level.level).toBe("传奇");
  });
});
