import { useQuery } from "@tanstack/react-query";
import type { AssignmentDraft } from "@/features/assignments/draft";
import { previewTest } from "@/features/tests/api";
import type { components } from "@quizzivy/sdk";

type Paper = Readonly<{
  questions: readonly components["schemas"]["StudentQuestion"][];
  groups?: readonly components["schemas"]["StudentGroup"][];
}>;

/**
 * listeningMs is how long the paper's recordings last when each is heard
 * once: the questions' own and the listening groups'. A file used in two
 * places counts once, so the sum is the least a student needs.
 */
export function listeningMs(paper: Paper): number {
  const files = new Map<string, number>();
  const hear = (asset: components["schemas"]["MediaAsset"] | null | undefined) => {
    if (asset?.kind === "audio") files.set(asset.id, asset.durationMs ?? 0);
  };
  for (const question of paper.questions) hear(question.media);
  for (const group of paper.groups ?? []) {
    const played = new Set(group.recordings.map((recording) => recording.assetId));
    group.assets.filter((asset) => played.has(asset.id)).forEach(hear);
  }
  return [...files.values()].reduce((sum, ms) => sum + ms, 0);
}

/**
 * useListeningOverrun is the minutes of recordings in the draft's version
 * when they outlast its time limit, rounded up, and null when they fit, when
 * the assignment has no time limit, or while that is not known (T-V11.8). A
 * version never changes, so it is read once.
 */
export function useListeningOverrun(draft: AssignmentDraft): number | null {
  const { picked, mode, durationMinutes } = draft;
  const timed = mode === "strict" && (picked?.version.audioCount ?? 0) > 0;
  const listening = useQuery({
    queryKey: ["teacher-test-listening", picked?.testId, picked?.version.version],
    queryFn: ({ signal }) =>
      previewTest(picked?.testId ?? "", picked?.version.version, signal).then(
        listeningMs,
      ),
    enabled: timed,
    staleTime: Infinity,
  });
  if (!timed || listening.data === undefined) return null;
  return listening.data > durationMinutes * 60_000
    ? Math.ceil(listening.data / 60_000)
    : null;
}
