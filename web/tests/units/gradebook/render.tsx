import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { Toaster } from "@/components/ui/sonner";
import GradebookPage from "@/features/gradebook/pages/teacher/GradebookPage";

/** renderGradebook opens the gradebook at `search`, with the pages it links to. */
export function renderGradebook(search = "") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: "/teacher/gradebook", element: <GradebookPage /> },
      { path: "/teacher/assignments/:id", element: <p>bài giao</p> },
      { path: "/teacher/assignments/new", element: <p>giao bài</p> },
    ],
    { initialEntries: [`/teacher/gradebook${search}`] },
  );
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), router, client };
}
