import { describe, expect, it } from "vitest";
import {
  createLocaleRewrite,
  getHtmlAttributes,
  localizeHref,
  parseCookieHeader,
  resolveLocale,
  resolveLocaleDetailed,
  serializeLocaleCookie,
  stripLocalePrefix,
} from "../src/index";

const config = { locales: ["es", "fr", "ar"], defaultLocale: "en" };
const req = (path = "/", headers: Record<string, string> = {}) =>
  new Request(`http://example.com${path}`, { headers });

describe("resolveLocale", () => {
  it("falls back to the default locale", () => {
    expect(resolveLocale(req(), config)).toBe("en");
  });
  it("uses Accept-Language with quality ordering and language fallback", () => {
    expect(resolveLocale(req("/", { "accept-language": "de;q=0.9, fr-CA;q=0.8, en;q=0.1" }), config)).toBe("fr");
    expect(resolveLocale(req("/", { "accept-language": "ja, ko" }), config)).toBe("en");
  });
  it("prefers the cookie over Accept-Language", () => {
    const r = resolveLocaleDetailed(req("/", { cookie: "a=1; generic-translation-locale=es; b=2", "accept-language": "fr" }), config);
    expect(r).toMatchObject({ locale: "es", source: "cookie" });
  });
  it("ignores an unsupported cookie value", () => {
    expect(resolveLocale(req("/", { cookie: "generic-translation-locale=xx", "accept-language": "fr" }), config)).toBe("fr");
  });
  it("honours a custom cookie name", () => {
    expect(resolveLocale(req("/", { cookie: "lang=es" }), { ...config, cookieName: "lang" })).toBe("es");
  });
  it("ignores URL prefixes unless a prefix mode is on", () => {
    expect(resolveLocale(req("/fr/about"), config)).toBe("en");
    const r = resolveLocaleDetailed(req("/fr/about", { cookie: "generic-translation-locale=es" }), { ...config, localePrefix: "as-needed" });
    expect(r).toMatchObject({ locale: "fr", source: "url", pathname: "/about" });
  });
  it("as-needed: unprefixed URL means the default locale unless a cookie says otherwise", () => {
    const c = { ...config, localePrefix: "as-needed" as const };
    expect(resolveLocale(req("/about", { "accept-language": "fr" }), c)).toBe("en");
    expect(resolveLocale(req("/about", { cookie: "generic-translation-locale=es" }), c)).toBe("es");
  });
  it("always: unprefixed URL negotiates", () => {
    expect(resolveLocale(req("/about", { "accept-language": "fr" }), { ...config, localePrefix: "always" })).toBe("fr");
  });
  it("accepts plain request-like objects", () => {
    const headers = new Headers({ "accept-language": "es" });
    expect(resolveLocale({ url: "/x", headers }, config)).toBe("es");
  });
});

describe("cookies", () => {
  it("parses and decodes", () => {
    expect(parseCookieHeader('a=1; b=%C3%A9; c="q"')).toEqual({ a: "1", b: "é", c: "q" });
    expect(parseCookieHeader(null)).toEqual({});
  });
  it("serializes a Set-Cookie value", () => {
    const value = serializeLocaleCookie("pt-BR");
    expect(value).toBe("generic-translation-locale=pt-BR; Path=/; Max-Age=31536000; SameSite=Lax");
    expect(serializeLocaleCookie("fr", { secure: true, domain: "x.dev", maxAge: 5, name: "l" })).toBe(
      "l=fr; Path=/; Max-Age=5; Domain=x.dev; SameSite=Lax; Secure",
    );
    expect(parseCookieHeader(value.split(";")[0])).toEqual({ "generic-translation-locale": "pt-BR" });
  });
});

describe("prefix helpers", () => {
  it("strips prefixes case-insensitively", () => {
    expect(stripLocalePrefix("/FR/a/b", config)).toEqual({ locale: "fr", pathname: "/a/b" });
    expect(stripLocalePrefix("/fr", config)).toEqual({ locale: "fr", pathname: "/" });
    expect(stripLocalePrefix("/frog", config)).toEqual({ pathname: "/frog" });
  });
  it("localizes hrefs", () => {
    const c = { ...config, localePrefix: "as-needed" as const };
    expect(localizeHref("/about?x=1#h", "fr", c)).toBe("/fr/about?x=1#h");
    expect(localizeHref("/fr/about", "en", c)).toBe("/about");
    expect(localizeHref("/", "fr", c)).toBe("/fr");
    expect(localizeHref("/about", "en", { ...c, localePrefix: "always" })).toBe("/en/about");
    expect(localizeHref("/fr/about", "es", { ...c, localePrefix: "never" })).toBe("/about");
    expect(localizeHref("https://x.dev/a", "fr", c)).toBe("https://x.dev/a");
    expect(localizeHref("#top", "fr", c)).toBe("#top");
    expect(localizeHref("//cdn.x/a", "fr", c)).toBe("//cdn.x/a");
  });
  it("reports html attributes", () => {
    expect(getHtmlAttributes("ar")).toEqual({ lang: "ar", dir: "rtl" });
    expect(getHtmlAttributes("fr")).toEqual({ lang: "fr", dir: "ltr" });
  });
});

describe("createLocaleRewrite", () => {
  const rewrite = () => createLocaleRewrite({ ...config, localePrefix: "as-needed" });
  it("strips the prefix on input and remembers the locale", () => {
    const r = rewrite();
    const out = r.input({ url: new URL("http://x.dev/fr/about?q=1") });
    expect(out?.pathname).toBe("/about");
    expect(out?.search).toBe("?q=1");
    expect(r.getLocale()).toBe("fr");
    expect(r.input({ url: new URL("http://x.dev/about") })).toBeUndefined();
    expect(r.getLocale()).toBe("en");
  });
  it("adds the prefix on output for the current locale", () => {
    const r = rewrite();
    r.setLocale("es");
    expect(r.output({ url: new URL("http://x.dev/pricing") })?.pathname).toBe("/es/pricing");
    r.setLocale("en");
    expect(r.output({ url: new URL("http://x.dev/pricing") })).toBeUndefined();
  });
  it("is inert in never mode", () => {
    const r = createLocaleRewrite({ ...config, localePrefix: "never" });
    expect(r.input({ url: new URL("http://x.dev/fr/a") })).toBeUndefined();
    expect(r.output({ url: new URL("http://x.dev/a") })).toBeUndefined();
  });
});
