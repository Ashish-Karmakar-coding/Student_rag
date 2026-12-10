import { describe, it, expect } from "vitest";
import { parseBatchTags } from "./conceptTagger.js";

describe("parseBatchTags", () => {
  it("maps numbered keys to chunks in order, lowercased", () => {
    const raw = '{"1":["Mitosis","cell cycle"],"2":["meiosis"]}';
    expect(parseBatchTags(raw, 2)).toEqual([["mitosis", "cell cycle"], ["meiosis"]]);
  });

  it("tolerates markdown fences and chatter around the JSON", () => {
    const raw = 'Sure!\n```json\n{"1":["osmosis"]}\n```\nHope that helps.';
    expect(parseBatchTags(raw, 1)).toEqual([["osmosis"]]);
  });

  it("falls back only for missing or invalid excerpts, keeping alignment", () => {
    const raw = '{"1":["mitosis"],"3":"not an array"}';
    expect(parseBatchTags(raw, 3)).toEqual([["mitosis"], ["general"], ["general"]]);
  });

  it("falls back for every excerpt on unparseable output", () => {
    expect(parseBatchTags("no json here", 2)).toEqual([["general"], ["general"]]);
    expect(parseBatchTags('["a","b"]', 1)).toEqual([["general"]]);
  });
});
