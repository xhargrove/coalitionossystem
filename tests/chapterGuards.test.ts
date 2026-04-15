import { describe, expect, it } from "vitest";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { requireSameChapter } from "@/lib/server/chapterGuards";

describe("requireSameChapter", () => {
  it("throws cross_chapter when chapters differ", () => {
    try {
      requireSameChapter("a", "b");
      expect.fail("expected throw");
    } catch (e) {
      expect(isChapterOperationError(e)).toBe(true);
      if (isChapterOperationError(e)) {
        expect(e.statusCode).toBe(403);
        expect(e.code).toBe("cross_chapter");
      }
    }
  });

  it("does not throw when equal", () => {
    expect(() => requireSameChapter("x", "x")).not.toThrow();
  });
});
