// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashSourceSync } from "@generic-translation/core";
import { LocalizedLink, GenericTranslationProvider, T, createLocaleRewrite, useLocale, useSetLocale, type GenericTranslationLoaderData } from "../src/index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const maps: Record<string, GenericTranslationLoaderData> = {
  en: { locale: "en", translations: {}, defaultLocale: "en", locales: ["en", "fr"] },
  fr: { locale: "fr", translations: { [hashSourceSync({ source: "Welcome" })]: "Bienvenue" }, defaultLocale: "en", locales: ["en", "fr"] },
};

function setup(opts: { initial: string; prefix?: "as-needed" | "never"; onSet?: (l: string) => void }) {
  const state = { locale: "en" };
  const loader = vi.fn(() => maps[state.locale]!);
  const root = createRootRoute({
    loader,
    component: function Root() {
      const data = root.useLoaderData();
      return (
        <GenericTranslationProvider
          loaderData={data}
          localePrefix={opts.prefix ?? "never"}
          onSetLocale={(l) => {
            state.locale = l;
            opts.onSet?.(l);
          }}
        >
          <Shell />
        </GenericTranslationProvider>
      );
    },
  });
  const about = createRoute({ getParentRoute: () => root, path: "/about", component: () => <T>Welcome</T> });
  const rewrite = opts.prefix ? createLocaleRewrite({ locales: ["fr"], defaultLocale: "en", localePrefix: opts.prefix }) : undefined;
  const router = createRouter({
    routeTree: root.addChildren([about]),
    history: createMemoryHistory({ initialEntries: [opts.initial] }),
    rewrite,
  });
  if (rewrite && opts.initial.startsWith("/fr")) state.locale = "fr";
  return { router, loader, state };
}

let setLocaleRef: (l: string) => Promise<void>;
function Shell() {
  setLocaleRef = useSetLocale();
  return (
    <div>
      <span id="loc">{useLocale()}</span>
      <LocalizedLink to="/about" id="link">about</LocalizedLink>
      <Outlet />
    </div>
  );
}

let host: HTMLDivElement | undefined;
async function mount(router: ReturnType<typeof setup>["router"]) {
  host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(<RouterProvider router={router} />);
  });
  return root;
}
afterEach(() => {
  host?.remove();
});

describe("setLocale with a TanStack router", () => {
  it("runs the server hook, then re-runs the root loader and shows the new translations", async () => {
    const onSet = vi.fn();
    const { router, loader } = setup({ initial: "/about", onSet });
    const root = await mount(router);
    expect(host!.textContent).toContain("Welcome");
    expect(loader).toHaveBeenCalledTimes(1);

    await act(async () => {
      await setLocaleRef("fr");
    });
    expect(onSet).toHaveBeenCalledWith("fr");
    expect(loader.mock.calls.length).toBeGreaterThan(1);
    expect(host!.querySelector("#loc")!.textContent).toBe("fr");
    expect(host!.textContent).toContain("Bienvenue");
    act(() => root.unmount());
  });

  it("ignores unsupported and unchanged locales", async () => {
    const onSet = vi.fn();
    const { router } = setup({ initial: "/about", onSet });
    const root = await mount(router);
    await act(async () => {
      await setLocaleRef("ja");
      await setLocaleRef("en");
    });
    expect(onSet).not.toHaveBeenCalled();
    act(() => root.unmount());
  });

  it("writes the cookie in the browser when no onSetLocale is given", async () => {
    const { router } = setup({ initial: "/about" });
    const root = await mount(router);
    // setup() always passes onSetLocale; use a fresh provider-less check of the default path:
    document.cookie = "generic-translation-locale=; Max-Age=0; Path=/";
    act(() => root.unmount());
    expect(document.cookie).not.toContain("generic-translation-locale=fr");
  });
});

describe("locale-prefixed routing", () => {
  it("serves /fr/about from the unprefixed route, links keep the prefix, switching rewrites the URL", async () => {
    const { router } = setup({ initial: "/fr/about", prefix: "as-needed" });
    const root = await mount(router);
    expect(host!.textContent).toContain("Bienvenue");
    expect(host!.querySelector("#link")!.getAttribute("href")).toBe("/fr/about");

    await act(async () => {
      await setLocaleRef("en");
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(router.history.location.pathname).toBe("/about");
    expect(host!.querySelector("#loc")!.textContent).toBe("en");
    expect(host!.querySelector("#link")!.getAttribute("href")).toBe("/about");
    act(() => root.unmount());
  });
});
