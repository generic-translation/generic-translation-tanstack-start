import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashSourceSync } from "@generic-translation/core";
import { clearTranslationCache, createGenericTranslation, loadGenericTranslation, loadTranslationMap } from "../src/server";

const config = { locales: ["es", "fr", "ar"], defaultLocale: "en" };
const h = (source: string, context?: string) => hashSourceSync(context ? { source, context } : { source });
let dir: string;

beforeEach(async () => {
  clearTranslationCache();
  dir = await mkdtemp(join(tmpdir(), "generic-translation-start-"));
  await writeFile(join(dir, "fr.json"), JSON.stringify({ [h("Hello")]: "Bonjour" }));
  await writeFile(join(dir, "es.json"), JSON.stringify({ [h("Hello")]: "Hola" }));
  await writeFile(join(dir, "ar.json"), "not json");
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const req = (headers: Record<string, string> = {}, path = "/") => new Request(`http://x.dev${path}`, { headers });

describe("loadGenericTranslation", () => {
  it("loads the detected locale's map from disk", async () => {
    const data = await loadGenericTranslation({ ...config, translationsDir: dir, request: req({ "accept-language": "fr-CH,fr;q=0.9" }) });
    expect(data.locale).toBe("fr");
    expect(data.direction).toBe("ltr");
    expect(data.locales).toEqual(["en", "es", "fr", "ar"]);
    expect(data.translations[h("Hello")]).toBe("Bonjour");
  });
  it("cookie beats Accept-Language", async () => {
    const data = await loadGenericTranslation({ ...config, translationsDir: dir, request: req({ cookie: "generic-translation-locale=es", "accept-language": "fr" }) });
    expect(data.locale).toBe("es");
    expect(data.translations[h("Hello")]).toBe("Hola");
  });
  it("skips loading for the default locale and without a request", async () => {
    const loader = vi.fn(async () => ({ x: "y" }));
    const data = await loadGenericTranslation({ ...config, loadTranslations: loader });
    expect(data).toMatchObject({ locale: "en", translations: {} });
    expect(loader).not.toHaveBeenCalled();
  });
  it("accepts a router context and a forced locale", async () => {
    const viaContext = await loadGenericTranslation({ ...config, translationsDir: dir, context: { request: req({ "accept-language": "es" }) } });
    expect(viaContext.locale).toBe("es");
    const forced = await loadGenericTranslation({ ...config, translationsDir: dir, request: req(), locale: "fr" });
    expect(forced.locale).toBe("fr");
    const bogus = await loadGenericTranslation({ ...config, translationsDir: dir, request: req({ "accept-language": "fr" }), locale: "../../etc" });
    expect(bogus.locale).toBe("en");
  });
  it("reports direction for rtl locales and tolerates broken files", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const data = await loadGenericTranslation({ ...config, translationsDir: dir, request: req({ "accept-language": "ar" }) });
    expect(data).toMatchObject({ locale: "ar", direction: "rtl", translations: {} });
    expect(warn).toHaveBeenCalled();
  });
  it("uses a custom loader before disk", async () => {
    const data = await loadGenericTranslation({
      ...config,
      translationsDir: dir,
      loadTranslations: async (l) => ({ [h("Hello")]: `custom-${l}` }),
      request: req({ "accept-language": "fr" }),
    });
    expect(data.translations[h("Hello")]).toBe("custom-fr");
  });
  it("falls back to the CDN when disk has nothing", async () => {
    const urls: string[] = [];
    const fakeFetch = (async (url: string) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ [h("Hello")]: "Hallo" }), { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    await mkdir(join(dir, "empty"));
    const data = await loadGenericTranslation({
      locales: ["de"],
      defaultLocale: "en",
      translationsDir: join(dir, "empty"),
      projectId: "prj_123",
      baseUrl: "https://api.test",
      fetch: fakeFetch,
      request: req({ "accept-language": "de" }),
    });
    expect(urls).toEqual(["https://api.test/cdn/prj_123/de.json"]);
    expect(data.translations[h("Hello")]).toBe("Hallo");
  });
  it("never throws when the CDN fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const failing = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    const data = await loadGenericTranslation({ locales: ["de"], defaultLocale: "en", translationsDir: join(dir, "none"), projectId: "p", fetch: failing, request: req({ "accept-language": "de" }) });
    expect(data.translations).toEqual({});
  });
  it("caches maps for the TTL", async () => {
    const first = await loadTranslationMap("fr", { ...config, translationsDir: dir });
    await writeFile(join(dir, "fr.json"), JSON.stringify({ changed: "yes" }));
    expect(await loadTranslationMap("fr", { ...config, translationsDir: dir })).toBe(first);
    expect(await loadTranslationMap("fr", { ...config, translationsDir: dir, cacheTtlMs: 0 })).toEqual({ changed: "yes" });
  });
  it("createGenericTranslation binds the config", async () => {
    const genericTranslation = createGenericTranslation({ ...config, translationsDir: dir });
    expect(genericTranslation.resolveLocale(req({ "accept-language": "es" }))).toBe("es");
    expect((await genericTranslation.load({ request: req({ "accept-language": "es" }) })).translations[h("Hello")]).toBe("Hola");
  });
});
