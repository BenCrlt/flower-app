import { Toaster } from "@/components/ui/sonner";
import { EditionProvider } from "@/features/edition/EditionProvider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";

/**
 * Renders a screen the way the app does: real query client, a router, the
 * edition provider (which loads the editions through GraphQL) and the toaster.
 */
export function renderScreen(screen: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <EditionProvider>{screen}</EditionProvider>,
    }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });

  return {
    user: userEvent.setup(),
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <Toaster />
      </QueryClientProvider>,
    ),
  };
}
