import { createContext, use } from "react";
import { useQuery } from "@tanstack/react-query";
import { mediaLink, mediaUrlQuery, type FileLink } from "./api";

/** LessonFilesContext is where a lesson's files come from: the student's own address for each, unless a teacher is looking at the lesson. */
export const LessonFilesContext = createContext<FileLink>(mediaLink);

/** useFileLink is the signed address of one of the lesson's files. */
export function useFileLink(assetId: string) {
  return useQuery(mediaUrlQuery(assetId, use(LessonFilesContext)));
}
