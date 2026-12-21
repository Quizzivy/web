import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { FileLink } from "@/features/learn/api";
import type { components } from "@/lib/api/schema";
import { lessonQuery, type CourseLesson } from "./api";

type MediaAsset = components["schemas"]["MediaAsset"];

const SIGNED_MS = 10 * 60_000;

/** filesOf are the files a lesson shows: its video or recording, and the ones in its text. */
export function filesOf(
  lesson: Pick<CourseLesson, "media" | "contentAssets">,
): readonly MediaAsset[] {
  return [
    ...(lesson.media === null ? [] : [lesson.media]),
    ...(lesson.contentAssets ?? []),
  ];
}

function signed(url: string) {
  return { url, expiresAt: new Date(Date.now() + SIGNED_MS).toISOString() };
}

/**
 * useLessonFiles gives a teacher's preview the addresses of a lesson's
 * files. The first time it hands out the one that came with the file in
 * `held`; asked again, since that one has run out or failed, it reads the
 * lesson anew for another.
 */
export function useLessonFiles(
  lessonId: string,
  held: readonly MediaAsset[],
): FileLink {
  const client = useQueryClient();
  const [link] = useState((): FileLink => {
    const given = new Set<string>();
    return async (assetId) => {
      const first = held.find((file) => file.id === assetId)?.url;
      if (first !== undefined && !given.has(first)) {
        given.add(first);
        return signed(first);
      }
      const lesson = await client.query({
        ...lessonQuery(lessonId),
        staleTime: 0,
      });
      const file = filesOf(lesson).find((one) => one.id === assetId);
      if (file === undefined) throw new Error(`lesson has no file ${assetId}`);
      given.add(file.url);
      return signed(file.url);
    };
  });
  return link;
}
