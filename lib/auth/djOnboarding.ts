import { redirect } from "next/navigation";
import { isDjProfileOnboardingComplete } from "@/lib/server/djProfileOperations";

/** Sends DJs to `/chapter/dj/profile` until onboarding is completed for this chapter. */
export async function redirectIfDjOnboardingIncomplete(
  userId: string,
  chapterId: string
): Promise<void> {
  if (await isDjProfileOnboardingComplete(userId, chapterId)) {
    return;
  }
  redirect(`/chapter/dj/profile?chapterId=${encodeURIComponent(chapterId)}`);
}
