import { queryOptions } from "@tanstack/react-query";
import { GRADEBOOK_QUERY_ROOT } from "@/features/assignments/components/GradebookDialog";
import { api, downloadFile } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { saveDownloadedFile } from "@/lib/saveFile";

export type Gradebook = components["schemas"]["Gradebook"];
export type GradebookColumn = components["schemas"]["GradebookColumn"];
export type GradebookRow = components["schemas"]["GradebookRow"];
export type GradebookCell = components["schemas"]["GradebookCell"];

/** GRADEBOOK_PAGE_SIZE is the rows a page holds: the contract's default (O-20). */
export const GRADEBOOK_PAGE_SIZE = 25;

/** GradebookParams names the class, the term and the page; each left out is the server's choice. */
export interface GradebookParams {
  classId?: string | null | undefined;
  termId?: string | null | undefined;
  /** allTerms asks for every term at once; `termId` is then left out. */
  allTerms?: boolean | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

function queryOf(params: GradebookParams): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  if (params.classId) query["classId"] = params.classId;
  if (params.allTerms === true) query["allTerms"] = true;
  else if (params.termId) query["termId"] = params.termId;
  if (params.page !== undefined && params.page > 1) query["page"] = params.page;
  query["limit"] = params.limit ?? GRADEBOOK_PAGE_SIZE;
  return query;
}

/** getGradebook reads one class's gradebook for one term, a page of rows at a time. */
export function getGradebook(params: GradebookParams, signal?: AbortSignal) {
  const query = queryOf(params);
  return api("get", "/teacher/gradebook", signal ? { query, signal } : { query });
}

/**
 * gradebookQuery is the gradebook of `params`, read again when the window
 * regains focus and after a weight changes (GradebookDialog), and never on a
 * timer: a gradebook left open must not query all day (R9). Another page of
 * the same class and term keeps the page shown while it loads; another class
 * or term does not, so no grade is ever drawn under the wrong class.
 */
export function gradebookQuery(params: GradebookParams) {
  const scope = {
    classId: params.classId ?? null,
    termId: params.allTerms === true ? null : (params.termId ?? null),
    allTerms: params.allTerms === true,
  };
  return queryOptions({
    queryKey: [
      GRADEBOOK_QUERY_ROOT,
      {
        ...scope,
        page: params.page ?? 1,
        limit: params.limit ?? GRADEBOOK_PAGE_SIZE,
      },
    ] as const,
    queryFn: ({ signal }) => getGradebook(params, signal),
    refetchOnWindowFocus: true,
    placeholderData: (previous, query) => {
      const key = query?.queryKey[1];
      return key?.classId === scope.classId &&
        key.termId === scope.termId &&
        key.allTerms === scope.allTerms
        ? previous
        : undefined;
    },
  });
}

/**
 * pageOfStudent finds the page of GRADEBOOK_PAGE_SIZE rows that holds
 * `studentId` in the class and term of `params`, reading the rows a hundred at
 * a time, or null when the student is not a row of the gradebook.
 */
export async function pageOfStudent(
  params: Omit<GradebookParams, "page" | "limit">,
  studentId: string,
  signal?: AbortSignal,
): Promise<number | null> {
  const limit = 100;
  for (let page = 1; ; page += 1) {
    const read = await getGradebook({ ...params, page, limit }, signal);
    const index = read.items.findIndex((row) => row.student.id === studentId);
    if (index >= 0)
      return Math.floor(((page - 1) * limit + index) / GRADEBOOK_PAGE_SIZE) + 1;
    if (page * limit >= read.total) return null;
  }
}

/** ExportFormat is the file a gradebook is exported as. */
export type ExportFormat = "csv" | "xlsx";

/** ExportScope is what an export holds: the class shown, or every class. */
export type ExportScope = "class" | "all";

/** GradebookExport is what the export dialog asks for. */
export interface GradebookExport {
  format: ExportFormat;
  scope: ExportScope;
  classId: string | null;
  termId: string | null;
  /** allTerms exports every term at once, as the gradebook shows it with no term. */
  allTerms: boolean;
  comments: boolean;
}

/**
 * exportFileName is the name an export is saved under when the server gives
 * none: "gradebook.csv", "gradebook.xlsx", or
 * "gradebook.zip" for every class as CSV, which the server sends as a ZIP of
 * one CSV per class.
 */
export function exportFileName(request: Pick<GradebookExport, "format" | "scope">) {
  if (request.format === "xlsx") return "gradebook.xlsx";
  return request.scope === "all" ? "gradebook.zip" : "gradebook.csv";
}

/**
 * exportGradebook downloads the gradebook through the API client, with the
 * bearer token in the request's header and never in an address, saves it
 * under the name the server gives or else `exportFileName`, and returns the
 * name it was saved under.
 */
export async function exportGradebook(request: GradebookExport): Promise<string> {
  const query: Record<string, unknown> = {
    format: request.format,
    scope: request.scope,
  };
  if (request.classId !== null && request.scope === "class")
    query["classId"] = request.classId;
  if (request.allTerms) query["allTerms"] = true;
  else if (request.termId !== null) query["termId"] = request.termId;
  if (request.comments) query["comments"] = true;
  const file = await downloadFile("/teacher/gradebook/export", query);
  return saveDownloadedFile(file, exportFileName(request));
}
