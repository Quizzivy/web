import type { AttemptReview, LateAnswer } from "./api";

/** LateEntry is one question's late answer with the question's number on the paper. */
export type LateEntry = Readonly<{
  questionId: string;
  number: number;
  late: LateAnswer;
}>;

/** LateAnswers is a paper's late answers in its own order: those a teacher can still accept, and those accepted together at one moment. */
export type LateAnswers = Readonly<{
  waiting: readonly LateEntry[];
  accepted: readonly Readonly<{
    at: string;
    by: string | null;
    entries: readonly LateEntry[];
  }>[];
}>;

/** lateAnswersOf reads what arrived after the paper's time ran out. An answer the retention policy removed can no longer be accepted, and does not wait. */
export function lateAnswersOf(
  data: Pick<AttemptReview, "questions" | "lateAnswers">,
): LateAnswers {
  const entries = data.questions.flatMap(({ id }, index): LateEntry[] => {
    const late = data.lateAnswers?.[id];
    return late === undefined ? [] : [{ questionId: id, number: index + 1, late }];
  });
  const accepted = new Map<
    string,
    { at: string; by: string | null; entries: LateEntry[] }
  >();
  for (const entry of entries) {
    const { acceptedAt: at, acceptedBy: by = null } = entry.late;
    if (at === null) continue;
    const key = `${at}|${by ?? ""}`;
    const together = accepted.get(key) ?? { at, by, entries: [] };
    together.entries.push(entry);
    accepted.set(key, together);
  }
  return {
    waiting: entries.filter(
      ({ late }) => late.acceptedAt === null && late.answerRemoved !== true,
    ),
    accepted: [...accepted.values()].sort((a, b) => a.at.localeCompare(b.at)),
  };
}
