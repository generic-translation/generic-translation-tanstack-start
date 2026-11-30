import type { ReactNode } from "react";
import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { GenericTranslationProvider, getHtmlAttributes } from "@generic-translation/tanstack-start";
import { getGenericTranslationData, setLocaleFn } from "../generic-translation";

export const Route = createRootRoute({
  head: () => ({
    meta: [{ charSet: "utf-8" }, { name: "viewport", content: "width=device-width, initial-scale=1" }, { title: "Generic Translation + TanStack Start" }],
  }),
  // Runs on the server for the first request and through the server function on client navigations.
  loader: () => getGenericTranslationData(),
  component: RootComponent,
});

function RootComponent() {
  const genericTranslation = Route.useLoaderData();
  const { lang, dir } = getHtmlAttributes(genericTranslation.locale);
  return (
    <html lang={lang} dir={dir}>
      <head>
        <HeadContent />
      </head>
      <body>
        <GenericTranslationProvider loaderData={genericTranslation} onSetLocale={(locale) => setLocaleFn({ data: locale })}>
          <Outlet />
        </GenericTranslationProvider>
        <Scripts />
      </body>
    </html>
  );
}
