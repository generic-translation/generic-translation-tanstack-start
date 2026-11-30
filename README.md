# @generic-translation/tanstack-start

> **Not on npm yet.** The `@generic-translation/*` packages are not published to the npm registry, so `pnpm add @generic-translation/tanstack-start` will not work as written until they are. For now, clone [generic-translation/generic-translation](https://github.com/generic-translation/generic-translation) with `--recurse-submodules`, run `pnpm run bootstrap`, and link the packages (`pnpm add link:/path/to/generic-translation/packages/tanstack-start`, plus `link:` overrides for `@generic-translation/core` and `@generic-translation/react`, see `pnpm-workspace.yaml` here for the pattern).

[Generic Translation](https://generic-translation.pages.dev) for [TanStack Start](https://tanstack.com/start): the server decides the visitor's locale, loads that locale's translations, and the page renders translated on the first byte. Hydration then matches, because the client provider is fed the same data.

```bash
pnpm add @generic-translation/tanstack-start @generic-translation/react @generic-translation/core
```

Peer dependencies: `react >= 18`, `@tanstack/react-router`, and (for server functions) `@tanstack/react-start`. Written against TanStack Start 1.17x (Vite 8, `getRouter()`, `createServerFn().validator()`, `@tanstack/react-start/server`).

This package re-exports the whole `@generic-translation/react` surface under the same names (`T`, `Var`, `Num`, `Currency`, `DateTime`, `RelativeTime`, `Plural`, `Branch`, `LocaleSelector`, `useGenericTranslation`, `useDictionary`, `useLocale`, `useSetLocale`, `useLocales`, `useLocaleProperties`, `useLocaleDirection`, `useGenericTranslationContext`, `serializeChildren`, `localizePath`) except `GenericTranslationProvider`, which is replaced by a server-driven one. The `<T>` implementation is the unmodified `@generic-translation/react` one, and the `generic-translation` CLI treats imports from `@generic-translation/tanstack-start` exactly like imports from `@generic-translation/react`.

| Entry point | Use it in |
|-------------|-----------|
| `@generic-translation/tanstack-start` | Components, routes, router setup (isomorphic, no Node APIs) |
| `@generic-translation/tanstack-start/server` | Server functions / server-only modules (reads `public/_generic-translation/*.json`) |

## Setup

1. Extract and translate with the CLI so that `public/_generic-translation/{locale}.json` exists (`generic-translation translate`), or set `projectId` to serve from the Generic Translation CDN.
2. Define two server functions in your app (they must live in your source so Start's compiler can split them):

```ts
// src/generic-translation.ts
import { createServerFn } from "@tanstack/react-start";
import { getRequest, setCookie } from "@tanstack/react-start/server";
import { determineLocale } from "@generic-translation/core";
import { LOCALE_COOKIE, allLocales } from "@generic-translation/tanstack-start";
import { loadGenericTranslation } from "@generic-translation/tanstack-start/server";

export const config = { locales: ["es", "fr", "ar"], defaultLocale: "en" };

export const getGenericTranslationData = createServerFn({ method: "GET" }).handler(async () =>
  loadGenericTranslation({ ...config, request: getRequest() }),
);

export const setLocaleFn = createServerFn({ method: "POST" })
  .validator((locale: string) => locale)
  .handler(async ({ data }) => {
    const locale = determineLocale(data, allLocales(config));
    if (!locale) throw new Error(`unsupported locale "${data}"`);
    setCookie(LOCALE_COOKIE, locale, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
    return locale;
  });
```

3. Wire the root route:

```tsx
// src/routes/__root.tsx
import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { GenericTranslationProvider, getHtmlAttributes } from "@generic-translation/tanstack-start";
import { getGenericTranslationData, setLocaleFn } from "../generic-translation";

export const Route = createRootRoute({
  loader: () => getGenericTranslationData(),
  component: function Root() {
    const genericTranslation = Route.useLoaderData();
    const { lang, dir } = getHtmlAttributes(genericTranslation.locale);
    return (
      <html lang={lang} dir={dir}>
        <head><HeadContent /></head>
        <body>
          <GenericTranslationProvider loaderData={genericTranslation} onSetLocale={(l) => setLocaleFn({ data: l })}>
            <Outlet />
          </GenericTranslationProvider>
          <Scripts />
        </body>
      </html>
    );
  },
});
```

4. Use `<T>` anywhere below:

```tsx
import { T, Var, LocaleSelector } from "@generic-translation/tanstack-start";
<T>Hello <b><Var name="user">{name}</Var></b></T>
```

`examples/start-app` is exactly this setup.

## API

### `resolveLocale(request, config)` / `resolveLocaleDetailed(request, config)`

```ts
resolveLocale(request, { locales: ["es", "fr"], defaultLocale: "en", localePrefix: "never", cookieName: "generic-translation-locale" }): string
```

Order: URL prefix (only when `localePrefix` is `"as-needed"` or `"always"`), the `generic-translation-locale` cookie, `Accept-Language`, `defaultLocale`. Built on `determineLocale` from `@generic-translation/core`, so `fr-CA` negotiates to `fr`, and the result is always one of the configured locales (default first). Under `"as-needed"` an unprefixed URL means the default locale unless the cookie says otherwise (no `Accept-Language` guessing, so URLs stay canonical). `resolveLocaleDetailed` also returns `source` (`"url" | "cookie" | "accept-language" | "default"`) and the prefix-stripped `pathname`. `request` may be a `Request` or anything with `url` and `headers.get`.

### `loadGenericTranslation(options)` (from `/server`)

```ts
const data = await loadGenericTranslation({ ...config, request });   // or { context: { request } } or { locale: "fr" }
// { locale, defaultLocale, locales, direction, translations }
```

`translations` come from, in order: `loadTranslations(locale)` (custom), `{translationsDir}/{locale}.json` (default `public/_generic-translation`, relative to `process.cwd()`), then the Generic Translation CDN when `projectId` is set (`baseUrl`, `fetch` are optional). Maps are cached in memory for `cacheTtlMs` (default 60 s; `0` disables). It never throws: a missing or broken source logs a warning and yields `{}`, so the page renders the source text. The default locale (and same-language locales) skip loading. On serverless/edge hosts without a file system, use `loadTranslations` or `projectId`. `createGenericTranslation(config)` binds the config once; `loadTranslationMap`, `loadTranslationsFromDisk`, `clearTranslationCache` are also exported.

Call it from a server function used by the root route's `loader` (or `beforeLoad`); the result is plain JSON, safe to serialize into the page.

### `<GenericTranslationProvider loaderData onSetLocale? localePrefix? dictionary? …>`

Wraps the `@generic-translation/react` provider with `locale`/`translations` taken from `loaderData` (no client-side detection, so SSR and the first client render are identical, and `<html lang dir>` stays in sync). All other `@generic-translation/react` provider props (`dictionary`, `onLocaleChange`, `devApiKey`, …) pass through.

`setLocale(locale)` (from `useSetLocale()` or `<LocaleSelector>`) does the following:

1. ignores unsupported locales (after `determineLocale` negotiation) and the current one;
2. calls `onSetLocale(locale)`, typically your `setLocaleFn` server function that sets the cookie on the response (without it, `document.cookie` is written in the browser);
3. with a `localePrefix` other than `"never"`, pushes the localized URL;
4. `await router.invalidate()`, so the root loader runs again with the new cookie and new translations flow into the provider. There is no flash of untranslated text, because the old locale stays until the new data arrives.

### Cookie helpers

`LOCALE_COOKIE` (`"generic-translation-locale"`), `parseCookieHeader(header)`, `serializeLocaleCookie(locale, { maxAge, path, domain, sameSite, secure, name })` (a `Set-Cookie` value, for custom middleware or `Response` headers).

### Locale-prefixed routing (optional)

Routes are written once, without a prefix. A router `rewrite` strips `/fr` on the way in and re-adds it to generated links:

```ts
// src/router.tsx
import { createRouter } from "@tanstack/react-router";
import { createLocaleRewrite } from "@generic-translation/tanstack-start";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  // Create one per router: it remembers the locale of the URL being rendered (per request on the server).
  const rewrite = createLocaleRewrite({ locales: ["es", "fr"], defaultLocale: "en", localePrefix: "as-needed" });
  return createRouter({ routeTree, rewrite });
}
```

Give the same `localePrefix` to `resolveLocale`/`loadGenericTranslation` (so the URL decides) and to `<GenericTranslationProvider localePrefix>` (so switching moves to the localized URL). For links use `LocalizedLink` (a `Link` that rebuilds its `href` when the locale changes; a plain `Link` keeps a stale prefix because the internal path is unchanged). `localizeHref(href, locale, config)` converts a path for non-router uses (`<a>`, redirects), `stripLocalePrefix(pathname, config)` does the reverse. To redirect an unprefixed URL to the visitor's language, compare `resolveLocaleDetailed(request, …)` with the URL in `beforeLoad` and `throw redirect({ href: localizeHref(...) })`.

### Other exports

`getHtmlAttributes(locale)` → `{ lang, dir }`, `allLocales(config)`, and the types `LocaleConfig`, `LocalePrefix`, `GenericTranslationLoaderData`, `GenericTranslationServerConfig`, `GenericTranslationData`, `RequestLike`, `ResolvedLocale`, `LocaleRewrite`.

## What was verified

- Unit tests (vitest): locale resolution (cookie, `Accept-Language`, prefixes, plain request objects), cookie parse/serialize, prefix helpers and rewrite pair, `loadGenericTranslation` against a temp translations directory / custom loader / fake-fetch CDN / TTL cache / broken files, SSR with `react-dom/server` followed by `hydrateRoot` (no mismatch warnings, no locale flip), and `setLocale` with a real TanStack router on a memory history (loader re-run, prefix rewrite).
- `examples/start-app` was built with `vite build` (Start 1.170, Vite 8) and its production server handler was invoked directly with `Request`s: the HTML came back translated for `Accept-Language: fr`, cookie `es`, `ar` (with `dir="rtl"`) and the default.
- **Not verified:** a browser session against a running dev server (client-side navigation through the `getGenericTranslationData` RPC, the `setLocaleFn` POST and cookie round trip in a real browser), deployment adapters/edge runtimes, and Start versions other than 1.170.

## Development

```bash
pnpm install && pnpm build && pnpm test
pnpm typecheck
```

`pnpm-workspace.yaml` links `@generic-translation/core` and `@generic-translation/react` from `../core` and `../react` (build those first).

## License

MIT © Generic Translation contributors
