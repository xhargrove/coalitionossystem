import { ChapterOperationError } from "@/lib/server/chapterErrors";

export function requireSameChapter(
  actorChapterId: string,
  targetChapterId: string
): void {
  if (actorChapterId !== targetChapterId) {
    throw new ChapterOperationError(
      "Cannot manage roster outside your chapter",
      403,
      "cross_chapter"
    );
  }
}
