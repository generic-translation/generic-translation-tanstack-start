import { determineLocale, getLocaleDirection, standardizeLocale, parseAcceptLanguage } from "@generic-translation/core";

/** Name of the cookie that remembers the visitor's locale (shared with `@generic-translation/react`). */
export const LOCALE_COOKIE = "generic-translation-locale";

export type LocalePrefix = "never" | "as-needed" | "always";

export interface LocaleConfig {
  /** Target locales. The default locale is added automatically. */
  locales: string[];
  /** The locale your source content is written in. */
  defaultLocale: string;
  /**
   * URL locale prefix strategy.
   * - `"never"` (default): the URL never carries a locale; cookie / Accept-Language decide.
   * - `"as-needed"`: `/fr/about` for non-default locales, `/about` for the default one.
   * - `"always"`: every URL is prefixed, `/en/about`, `/fr/about`.
   */
  localePrefix?: LocalePrefix;
  /** Cookie name. Default `"generic-translation-locale"`. */
  cookieName?: string;
}

/** The little bit of `Request` that locale resolution needs (so it also works with plain objects). */
export interface RequestLike {
  url: string;
  headers: { get(name: string): string | null };
}

export type LocaleSource = "url" | "cookie" | "accept-language" | "default";

export interface ResolvedLocale {
  locale: string;
  source: LocaleSource;
  /** The pathname with a recognised locale prefix removed (only when the URL carried one). */
  pathname: string;
}

/** Default locale first, then the rest, without duplicates. */
export function allLocales(config: Pick<LocaleConfig, "locales" | "defaultLocale">): string[] {
  const out = [config.defaultLocale];
  for (const locale of config.locales ?? []) if (locale && !out.includes(locale)) out.push(locale);
  return out;
}

/** Parse a `Cookie` request header into a name/value record (values are URI-decoded). */
export function parseCookieHeader(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    if (!name || name in out) continue;
    let value = part.slice(eq + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) value = value.slice(1, -1);
    try {
      out[name] = decodeURIComponent(value);
    } catch {
      out[name] = value;
    }
  }
  return out;
}

export interface LocaleCookieOptions {
  name?: string;
  /** Seconds. Default one year. */
  maxAge?: number;
  path?: string;
  domain?: string;
  sameSite?: "Lax" | "Strict" | "None";
  secure?: boolean;
}

/** A `Set-Cookie` header value that stores `locale`. */
export function serializeLocaleCookie(locale: string, options: LocaleCookieOptions = {}): string {
  const parts = [`${options.name ?? LOCALE_COOKIE}=${encodeURIComponent(locale)}`];
  parts.push(`Path=${options.path ?? "/"}`);
  parts.push(`Max-Age=${options.maxAge ?? 31_536_000}`);
  if (options.domain) parts.push(`Domain=${options.domain}`);
  const sameSite = options.sameSite ?? "Lax";
  parts.push(`SameSite=${sameSite}`);
  if (options.secure || sameSite === "None") parts.push("Secure");
  return parts.join("; ");
}

/** Split `/fr/about` into `{ locale: "fr", pathname: "/about" }` when the first segment is a configured locale. */
export function stripLocalePrefix(
  pathname: string,
  config: Pick<LocaleConfig, "locales" | "defaultLocale">,
): { locale?: string; pathname: string } {
  const match = /^\/([^/]+)(\/.*)?$/.exec(pathname);
  if (match) {
    const segment = match[1]!.toLowerCase();
    const locale = allLocales(config).find((candidate) => candidate.toLowerCase() === segment);
    if (locale) return { locale, pathname: match[2] || "/" };
  }
  return { pathname: pathname || "/" };
}

function safeStandardize(locale: string): string {
  try {
    return standardizeLocale(locale);
  } catch {
    return locale;
  }
}

function negotiate(requested: string[], supported: string[]): string | undefined {
  try {
    return determineLocale(requested.map(safeStandardize), supported);
  } catch {
    return undefined;
  }
}

/** Like {@link resolveLocale} but also says where the answer came from. */
export function resolveLocaleDetailed(request: RequestLike, config: LocaleConfig): ResolvedLocale {
  const supported = allLocales(config);
  const mode = config.localePrefix ?? "never";
  let pathname = "/";
  try {
    pathname = new URL(request.url, "http://localhost").pathname;
  } catch {
    // keep "/"
  }

  if (mode !== "never") {
    const stripped = stripLocalePrefix(pathname, config);
    if (stripped.locale) return { locale: stripped.locale, source: "url", pathname: stripped.pathname };
  }

  const cookieValue = parseCookieHeader(request.headers.get("cookie"))[config.cookieName ?? LOCALE_COOKIE];
  if (cookieValue) {
    const fromCookie = negotiate([cookieValue], supported);
    if (fromCookie) return { locale: fromCookie, source: "cookie", pathname };
  }

  // An unprefixed URL under "as-needed" means the default locale, not "whatever the browser says".
  if (mode === "as-needed") return { locale: config.defaultLocale, source: "default", pathname };

  const accept = request.headers.get("accept-language");
  if (accept) {
    const fromHeader = negotiate(parseAcceptLanguage(accept), supported);
    if (fromHeader) return { locale: fromHeader, source: "accept-language", pathname };
  }
  return { locale: config.defaultLocale, source: "default", pathname };
}

/**
 * Decide the locale of a request: URL prefix (when `localePrefix` is not `"never"`), then the
 * `generic-translation-locale` cookie, then `Accept-Language`, then `defaultLocale`. Always returns one of
 * the configured locales.
 */
export function resolveLocale(request: RequestLike, config: LocaleConfig): string {
  return resolveLocaleDetailed(request, config).locale;
}

function isExternal(href: string): boolean {
  return /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(href) || href.startsWith("//");
}

/**
 * The public href for `href` in `locale` under the prefix strategy. External URLs, hash-only and
 * query-only links are returned unchanged; an existing locale prefix is replaced.
 */
export function localizeHref(href: string, locale: string, config: LocaleConfig): string {
  if (isExternal(href) || !href.startsWith("/")) return href;
  const mode = config.localePrefix ?? "as-needed";
  const suffixAt = href.search(/[?#]/);
  const path = suffixAt < 0 ? href : href.slice(0, suffixAt);
  const suffix = suffixAt < 0 ? "" : href.slice(suffixAt);
  const { pathname } = stripLocalePrefix(path, config);
  if (mode === "never" || (mode === "as-needed" && locale === config.defaultLocale)) return pathname + suffix;
  return (pathname === "/" ? `/${locale}` : `/${locale}${pathname}`) + suffix;
}

/** `{ lang, dir }` for `<html>` so the server markup matches what the client will keep in sync. */
export function getHtmlAttributes(locale: string): { lang: string; dir: "ltr" | "rtl" } {
  let dir: "ltr" | "rtl" = "ltr";
  try {
    dir = getLocaleDirection(locale);
  } catch {
    // unknown locale
  }
  return { lang: locale, dir };
}

/** A URL rewrite pair in the shape TanStack Router's `rewrite` option expects. */
export interface LocaleRewrite {
  input: (ctx: { url: URL }) => URL | undefined;
  output: (ctx: { url: URL }) => URL | undefined;
  /** The locale most recently seen in an incoming URL (or set with `setLocale`). */
  getLocale(): string;
  setLocale(locale: string): void;
}

/**
 * Locale-prefixed URLs for TanStack Router without duplicating the route tree: routes are
 * written without a prefix; `input` strips `/fr` from incoming URLs and `output` adds it back
 * to generated links. Create one per router (inside `getRouter()`) so concurrent SSR requests
 * do not share state.
 *
 * ```ts
 * const rewrite = createLocaleRewrite({ locales, defaultLocale, localePrefix: "as-needed" });
 * createRouter({ routeTree, rewrite });
 * ```
 */
export function createLocaleRewrite(config: LocaleConfig): LocaleRewrite {
  const mode = config.localePrefix ?? "as-needed";
  let current = config.defaultLocale;
  return {
    getLocale: () => current,
    setLocale(locale) {
      current = locale;
    },
    input({ url }) {
      if (mode === "never") return undefined;
      const stripped = stripLocalePrefix(url.pathname, config);
      if (stripped.locale) {
        current = stripped.locale;
        const next = new URL(url);
        next.pathname = stripped.pathname;
        return next;
      }
      if (mode === "as-needed") current = config.defaultLocale;
      return undefined;
    },
    output({ url }) {
      if (mode === "never") return undefined;
      const localized = localizeHref(url.pathname, current, { ...config, localePrefix: mode });
      if (localized === url.pathname) return undefined;
      const next = new URL(url);
      next.pathname = localized;
      return next;
    },
  };
}
