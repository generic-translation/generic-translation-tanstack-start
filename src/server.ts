import { GenericTranslation, getLocaleDirection, requiresTranslation } from "@generic-translation/core";
import {
  allLocales,
  resolveLocaleDetailed,
  type LocaleConfig,
  type RequestLike,
  type ResolvedLocale,
} from "./locale";

export {
  LOCALE_COOKIE,
  parseCookieHeader,
  resolveLocale,
  resolveLocaleDetailed,
  serializeLocaleCookie,
  localizeHref,
  stripLocalePrefix,
} from "./locale";
export type { LocaleConfig, RequestLike, LocalePrefix, LocaleCookieOptions } from "./locale";

export type TranslationMap = Record<string, string>;

/** Server-side configuration shared by `loadGenericTranslation` and the server-function helpers. */
export interface GenericTranslationServerConfig extends LocaleConfig {
  /** Directory holding `{locale}.json` maps. Relative paths resolve against `process.cwd()`. Default `public/_generic-translation`. */
  translationsDir?: string;
  /** Custom loader; consulted before the disk and the CDN. Return `undefined` to fall through. */
  loadTranslations?: (locale: string) => Promise<TranslationMap | undefined> | TranslationMap | undefined;
  /** Generic Translation project id: with no map on disk, `{locale}.json` is fetched from the Generic Translation CDN. */
  projectId?: string;
  /** Generic Translation API origin (CDN host). */
  baseUrl?: string;
  /** Custom `fetch` for the CDN request. */
  fetch?: typeof fetch;
  /** How long loaded maps are cached in memory, in ms. Default 60 000; use 0 to disable. */
  cacheTtlMs?: number;
}

export interface LoadGenericTranslationOptions extends GenericTranslationServerConfig {
  /** The incoming request (e.g. `getRequest()` inside a server function). */
  request?: RequestLike;
  /**
   * Alternatively, a router/middleware context. Its `request` is used; `context.locale`, when set
   * by your own middleware, overrides detection.
   */
  context?: { request?: RequestLike; locale?: string } | undefined;
  /** Force a locale instead of detecting it (still validated against `locales`). */
  locale?: string;
}

/** What the root loader returns and `<GenericTranslationProvider loaderData={…}>` consumes. Plain JSON. */
export interface GenericTranslationData {
  locale: string;
  defaultLocale: string;
  locales: string[];
  direction: "ltr" | "rtl";
  translations: TranslationMap;
}

const cache = new Map<string, { at: number; map: TranslationMap }>();
const warned = new Set<string>();

function warnOnce(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(`[generic-translation] ${message}`);
}

/** Forget cached translation maps (tests, or after rewriting `public/_generic-translation` at runtime). */
export function clearTranslationCache(): void {
  cache.clear();
}

function isMap(value: unknown): value is TranslationMap {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Read `{dir}/{locale}.json`. Returns `undefined` when the file does not exist or is invalid. */
export async function loadTranslationsFromDisk(dir: string, locale: string): Promise<TranslationMap | undefined> {
  // `locale` is always one of the configured locales; still refuse anything path-like.
  if (!/^[A-Za-z0-9_-]+$/.test(locale)) return undefined;
  try {
    const [fs, path] = await Promise.all([import("node:fs/promises"), import("node:path")]);
    const file = path.resolve(dir, `${locale}.json`);
    const parsed: unknown = JSON.parse(await fs.readFile(file, "utf8"));
    return isMap(parsed) ? parsed : undefined;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code !== "ENOENT") warnOnce(`could not read translations for "${locale}": ${(error as Error).message}`);
    return undefined;
  }
}

/**
 * Translation map for one locale: custom loader, then `translationsDir`, then the Generic Translation CDN
 * (when `projectId` is set). Cached briefly, never throws, `{}` when nothing is found.
 */
export async function loadTranslationMap(locale: string, config: GenericTranslationServerConfig): Promise<TranslationMap> {
  const ttl = config.cacheTtlMs ?? 60_000;
  const dir = config.translationsDir ?? "public/_generic-translation";
  const key = `${config.projectId ?? ""}|${dir}|${config.baseUrl ?? ""}|${locale}`;
  const hit = cache.get(key);
  if (ttl > 0 && hit && Date.now() - hit.at < ttl && !config.loadTranslations) return hit.map;

  let map: TranslationMap | undefined;
  try {
    if (config.loadTranslations) {
      const custom = await config.loadTranslations(locale);
      if (isMap(custom)) map = custom;
    }
  } catch (error) {
    warnOnce(`loadTranslations("${locale}") failed: ${(error as Error).message}`);
  }
  if (!map) map = await loadTranslationsFromDisk(dir, locale);
  if (!map && config.projectId) {
    try {
      const client = new GenericTranslation({ projectId: config.projectId, baseUrl: config.baseUrl, fetch: config.fetch });
      const fetched = await client.fetchCdn(locale);
      if (isMap(fetched)) map = fetched;
    } catch (error) {
      warnOnce(`could not fetch "${locale}" from the CDN: ${(error as Error).message}`);
    }
  }
  const result = map ?? {};
  if (ttl > 0 && !config.loadTranslations) cache.set(key, { at: Date.now(), map: result });
  return result;
}

function needsTranslation(defaultLocale: string, locale: string): boolean {
  try {
    return requiresTranslation(defaultLocale, locale);
  } catch {
    return defaultLocale !== locale;
  }
}

/**
 * Resolve the request's locale and load its translations. Call it from a server function used by
 * the root route's `loader` / `beforeLoad`, and hand the result to `<GenericTranslationProvider loaderData>`.
 */
export async function loadGenericTranslation(options: LoadGenericTranslationOptions): Promise<GenericTranslationData> {
  const config: GenericTranslationServerConfig = options;
  const supported = allLocales(config);
  const request = options.request ?? options.context?.request;

  let resolved: ResolvedLocale | undefined;
  let locale = options.locale ?? options.context?.locale;
  if (locale !== undefined) {
    // Validate forced locales the same way detection does.
    const probe = resolveLocaleDetailed(
      { url: "http://localhost/", headers: { get: (name) => (name === "cookie" ? `${config.cookieName ?? "generic-translation-locale"}=${encodeURIComponent(locale!)}` : null) } },
      config,
    );
    locale = probe.source === "cookie" ? probe.locale : config.defaultLocale;
  } else if (request) {
    resolved = resolveLocaleDetailed(request, config);
    locale = resolved.locale;
  } else {
    locale = config.defaultLocale;
  }
  if (!supported.includes(locale)) locale = config.defaultLocale;

  const translations = needsTranslation(config.defaultLocale, locale) ? await loadTranslationMap(locale, config) : {};
  let direction: "ltr" | "rtl" = "ltr";
  try {
    direction = getLocaleDirection(locale);
  } catch {
    // unknown locale
  }
  return { locale, defaultLocale: config.defaultLocale, locales: supported, direction, translations };
}

/**
 * Bind a configuration once: `const genericTranslation = createGenericTranslation({ locales, defaultLocale })` then
 * `genericTranslation.load({ request })`, `genericTranslation.resolveLocale(request)`.
 */
export function createGenericTranslation(config: GenericTranslationServerConfig) {
  return {
    config,
    load: (options: Omit<LoadGenericTranslationOptions, keyof GenericTranslationServerConfig> = {}) => loadGenericTranslation({ ...config, ...options }),
    resolveLocale: (request: RequestLike) => resolveLocaleDetailed(request, config).locale,
  };
}
