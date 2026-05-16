export type ReviewDimension =
  | "code_quality"
  | "functionality"
  | "security"
  | "community";

export interface CheckResult {
  name: string;
  dimension: ReviewDimension;
  passed: boolean;
  score: number;
  maxScore: number;
  detail: string;
  suggestion?: string;
}

export interface DimensionResult {
  score: number;
  maxScore: number;
  checks: CheckResult[];
  passed: boolean;
}

export interface ReviewReport {
  agentId: string;
  overallScore: number;
  maxScore: number;
  dimensions: {
    code_quality: DimensionResult;
    functionality: DimensionResult;
    security: DimensionResult;
    community: DimensionResult;
  };
  checks: CheckResult[];
  suggestions: string[];
  passed: boolean;
  passedThreshold: number;
  generatedAt: string;
  version: number;
}

export const REVIEW_PASS_THRESHOLD = 60;
export const AUTO_APPROVE_THRESHOLD = 80;
