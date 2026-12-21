import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ErrorBoundary } from "@/app/ErrorBoundary";
import CoursePage from "@/features/learn/pages/CoursePage";
import LessonPage from "@/features/learn/pages/LessonPage";
import StudentLayout from "@/layouts/StudentLayout";
import { useAuthStore } from "@/stores/auth";
import { STUDENT } from "./support";

export const uid = (tail: string) =>
  `018f0000-0000-7000-8000-${tail.padStart(12, "0")}`;
export const COURSE = uid("b1");
export const LESSON = uid("e1");

/** showLearn opens a page of Learn in the student's shell, with its sibling pages as text. */
export function showLearn(path: string) {
  useAuthStore.getState().setSession("token", STUDENT);
  const router = createMemoryRouter(
    [
      {
        ErrorBoundary,
        children: [
          {
            element: <StudentLayout />,
            children: [
              { path: "/learn", element: <p>learn</p> },
              {
                path: "/learn/flashcards",
                element: <p>session</p>,
              },
              {
                path: "/learn/courses/:courseId",
                handle: {
                  detail: { titleKey: "student.course.title", back: "/learn" },
                },
                element: <CoursePage />,
              },
              {
                path: "/learn/lessons/:lessonId",
                handle: {
                  detail: { titleKey: "student.lesson.title", back: "/learn" },
                },
                element: <LessonPage />,
              },
            ],
          },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** refuse answers with the API's error envelope. */
export function refuse(
  status: number,
  code: string,
  details?: Record<string, unknown>,
) {
  return HttpResponse.json(
    {
      error: {
        code,
        message: "refused",
        requestId: "req-1",
        ...(details === undefined ? {} : { details }),
      },
    },
    { status },
  );
}
