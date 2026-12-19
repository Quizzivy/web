import {
  BookOpenText,
  CirclePlay,
  FileText,
  Headphones,
  Layers,
  type LucideIcon,
} from "lucide-react";
import type { LessonKind } from "./api";

/** KIND_ICON is the icon of each kind of lesson, on its row and on its page. */
export const KIND_ICON: Record<LessonKind, LucideIcon> = {
  reading: BookOpenText,
  video: CirclePlay,
  listening: Headphones,
  flashcards: Layers,
  test: FileText,
};
