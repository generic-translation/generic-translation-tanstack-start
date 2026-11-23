import { createServerFn } from "@tanstack/react-start";
import { getRequest, setCookie } from "@tanstack/react-start/server";
import { determineLocale } from "@loqua/core";
import { LOCALE_COOKIE, allLocales } from "@loqua/tanstack-start";
import { loadLoqua } from "@loqua/tanstack-start/server";

export const config = { locales: ["es", "fr", "ar"], defaultLocale: "en" };

/** Detects the request's locale (cookie, then Accept-Language) and loads public/_loqua/{locale}.json. */
export const getLoquaData = createServerFn({ method: "GET" }).handler(async () =>
  loadLoqua({ ...config, request: getRequest() }),
);

/** Stores the visitor's choice in the `loqua-locale` cookie. */
export const setLocaleFn = createServerFn({ method: "POST" })
  .validator((locale: string) => locale)
  .handler(async ({ data }) => {
    const supported = allLocales(config);
    const locale = determineLocale(data, supported);
    if (!locale) throw new Error(`unsupported locale "${data}"`);
    setCookie(LOCALE_COOKIE, locale, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
    return locale;
  });
