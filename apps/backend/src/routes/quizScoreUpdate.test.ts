import { describe, it, expect } from "vitest";
import { QuizScoreUpdateSchema } from "@study-tutor/shared";

describe("QuizScoreUpdateSchema (/quiz/answer-update body)", () => {
  it("accepts a concept with a 0–1 score", () => {
    expect(QuizScoreUpdateSchema.safeParse({ concept: "meiosis", score: 0.7 }).success).toBe(true);
  });

  it("rejects missing, string or out-of-range scores", () => {
    for (const score of [undefined, "0.7", -0.1, 1.5, NaN]) {
      expect(QuizScoreUpdateSchema.safeParse({ concept: "meiosis", score }).success).toBe(false);
    }
  });

  it("rejects an empty concept", () => {
    expect(QuizScoreUpdateSchema.safeParse({ concept: "", score: 0.5 }).success).toBe(false);
  });
});
