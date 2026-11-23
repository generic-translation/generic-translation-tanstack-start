import type { ReactNode } from "react";
import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { LoquaProvider, getHtmlAttributes } from "@loqua/tanstack-start";
import { getLoquaData, setLocaleFn } from "../loqua";

export const Route = createRootRoute({
  head: () => ({
    meta: [{ charSet: "utf-8" }, { name: "viewport", content: "width=device-width, initial-scale=1" }, { title: "Loqua + TanStack Start" }],
  }),
  // Runs on the server for the first request and through the server function on client navigations.
  loader: () => getLoquaData(),
  component: RootComponent,
});

function RootComponent() {
  const loqua = Route.useLoaderData();
  const { lang, dir } = getHtmlAttributes(loqua.locale);
  return (
    <html lang={lang} dir={dir}>
      <head>
        <HeadContent />
      </head>
      <body>
        <LoquaProvider loaderData={loqua} onSetLocale={(locale) => setLocaleFn({ data: locale })}>
          <Outlet />
        </LoquaProvider>
        <Scripts />
      </body>
    </html>
  );
}
