import { useCallback, useContext, useMemo, type ReactNode } from "react";
import { determineLocale } from "@generic-translation/core";
import { GenericTranslationContext, GenericTranslationProvider as ReactGenericTranslationProvider, type GenericTranslationProviderProps as ReactProviderProps } from "@generic-translation/react";
import { Link, useRouter } from "@tanstack/react-router";
import { LOCALE_COOKIE, localizeHref, type LocaleConfig, type LocalePrefix } from "./locale";

/** What `loadGenericTranslation()` returns. Only `locale` and `translations` are required. */
export interface GenericTranslationLoaderData {
  locale: string;
  translations: Record<string, string>;
  defaultLocale?: string;
  locales?: string[];
  direction?: "ltr" | "rtl";
}

export interface GenericTranslationProviderProps
  extends Omit<ReactProviderProps, "locale" | "translations" | "localeNavigation" | "detectLocale" | "loadTranslations"> {
  /** The root route's loader data (`loadGenericTranslation()` result). Prefer this over `locale`/`translations`. */
  loaderData?: GenericTranslationLoaderData;
  /** Alternative to `loaderData`. */
  locale?: string;
  /** Alternative to `loaderData`. */
  translations?: Record<string, string>;
  /** Must match the routing options of the server (`resolveLocale`) and of `createLocaleRewrite`. */
  localePrefix?: LocalePrefix;
  /** Cookie name; default `"generic-translation-locale"`. */
  cookieName?: string;
  /**
   * Called to persist a locale change on the server, typically a server function that sets the
   * cookie: `onSetLocale={(locale) => setLocaleFn({ data: locale })}`. Without it the cookie is
   * written in the browser (`document.cookie`).
   */
  onSetLocale?: (locale: string) => unknown;
}

/**
 * `@generic-translation/react`'s provider, driven by the server: the locale and translation map come from the
 * root loader (so SSR and hydration render identical markup), and `setLocale()` stores the
 * cookie, optionally moves to the localized URL, and invalidates the router so the loader runs
 * again with the new locale.
 */
export function GenericTranslationProvider(props: GenericTranslationProviderProps): ReactNode {
  const { loaderData, onSetLocale, localePrefix, cookieName, children, ...rest } = props;
  const locale = loaderData?.locale ?? props.locale ?? rest.defaultLocale ?? "en";
  const translations = loaderData?.translations ?? props.translations;
  const defaultLocale = rest.defaultLocale ?? loaderData?.defaultLocale;
  const locales = rest.locales ?? loaderData?.locales;
  const { locale: _l, translations: _t, ...baseRest } = rest as typeof rest & { locale?: string; translations?: unknown };

  return (
    <ReactGenericTranslationProvider
      {...baseRest}
      locale={locale}
      translations={translations}
      defaultLocale={defaultLocale}
      locales={locales}
      detectLocale={false}
    >
      <ServerLocaleBridge localePrefix={localePrefix} cookieName={cookieName} onSetLocale={onSetLocale}>
        {children}
      </ServerLocaleBridge>
    </ReactGenericTranslationProvider>
  );
}

function ServerLocaleBridge(props: {
  children?: ReactNode;
  localePrefix?: LocalePrefix;
  cookieName?: string;
  onSetLocale?: (locale: string) => unknown;
}): ReactNode {
  const ctx = useContext(GenericTranslationContext);
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined;
  const { onSetLocale, localePrefix = "never", cookieName = LOCALE_COOKIE } = props;
  const { locale: current, locales, defaultLocale } = ctx;

  const setLocale = useCallback(
    async (requested: string) => {
      const target = locales.includes(requested) ? requested : determineLocale(requested, locales);
      if (!target || target === current) return;
      if (onSetLocale) {
        await onSetLocale(target);
      } else if (typeof document !== "undefined") {
        document.cookie = `${cookieName}=${encodeURIComponent(target)}; Path=/; Max-Age=31536000; SameSite=Lax`;
      }
      if (!router) return;
      if (localePrefix !== "never") {
        const loc = router.state.location;
        const config: LocaleConfig = { locales, defaultLocale, localePrefix };
        const next = localizeHref(`${loc.pathname}${loc.searchStr ?? ""}${loc.hash ? `#${loc.hash}` : ""}`, target, config);
        router.history.push(next);
      }
      await router.invalidate();
    },
    [router, onSetLocale, localePrefix, cookieName, current, locales, defaultLocale],
  );

  const value = useMemo(() => ({ ...ctx, setLocale }), [ctx, setLocale]);
  return <GenericTranslationContext.Provider value={value}>{props.children}</GenericTranslationContext.Provider>;
}

/**
 * TanStack Router's `Link` that rebuilds its `href` when the locale changes. With a locale
 * prefix (`createLocaleRewrite`) the internal path of a page stays the same across locales, so a
 * plain `Link` would keep showing the old prefix until it remounts.
 */
export const LocalizedLink = ((props: Record<string, unknown>) => {
  const { locale } = useContext(GenericTranslationContext);
  const AnyLink = Link as unknown as (p: Record<string, unknown>) => ReactNode;
  return <AnyLink key={locale} {...props} />;
}) as unknown as typeof Link;
