// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashSourceSync, serializeJsx } from "@generic-translation/core";
import { GenericTranslationProvider, Num, Plural, T, Var, serializeChildren, useLocale, useGenericTranslation } from "../src/index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const kids = (
  <>
    Hello <b><Var name="user">Ann</Var></b>, you have{" "}
    <Plural n={3} one="one message">
      <Num>{3}</Num> messages
    </Plural>
    .
  </>
);
const tree = <T>{kids}</T>;
const source = serializeChildren(kids)!;
const frMessage = "Bonjour <0>{user}</0>, vous avez {n, plural, one {un message} other {{v0, number} messages}}.";

function App(): ReactNode {
  const t = useGenericTranslation();
  return (
    <main>
      <span data-locale>{useLocale()}</span>
      {tree}
      <p>{t("Save")}</p>
    </main>
  );
}

const data = {
  locale: "fr",
  translations: { [source.hash]: frMessage, [hashSourceSync({ source: "Save" })]: "Enregistrer" },
  defaultLocale: "en",
  locales: ["en", "fr"],
};

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("SSR and hydration", () => {
  it("serializes the same message the CLI would (sanity)", () => {
    expect(source.message).toBe(
      serializeJsx([
        { type: "text", value: "Hello " },
        { type: "element", children: [{ type: "var", kind: "var", name: "user" }] },
        { type: "text", value: ", you have " },
        { type: "plural", branches: { one: [{ type: "text", value: "one message" }], other: [{ type: "var", kind: "num" }, { type: "text", value: " messages" }] } },
        { type: "text", value: "." },
      ]).message,
    );
  });

  it("renders translated markup on the server (no router needed)", () => {
    const html = renderToString(
      <GenericTranslationProvider loaderData={data}>
        <App />
      </GenericTranslationProvider>,
    );
    expect(html).toContain("Bonjour");
    expect(html).toContain("<b>Ann</b>");
    expect(html).toContain("3 messages");
    expect(html).toContain("Enregistrer");
    expect(html).toContain(">fr<");
  });

  it("hydrates the server markup without mismatch warnings or a locale flip", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const element = (
      <GenericTranslationProvider loaderData={data}>
        <App />
      </GenericTranslationProvider>
    );
    const html = renderToString(element);
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = html;
    // Pretend the browser prefers another language: it must not override the server's choice.
    Object.defineProperty(navigator, "languages", { value: ["es"], configurable: true });
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, element);
    });
    expect(errors).not.toHaveBeenCalled();
    expect(container.innerHTML).toBe(html);
    expect(container.querySelector("[data-locale]")?.textContent).toBe("fr");
    expect(document.documentElement.lang).toBe("fr");
    act(() => root.unmount());
  });

  it("source locale renders the source text", () => {
    const html = renderToString(
      <GenericTranslationProvider loaderData={{ locale: "en", translations: {}, defaultLocale: "en", locales: ["en", "fr"] }}>
        <App />
      </GenericTranslationProvider>,
    );
    expect(html).toContain("Hello <b>Ann</b>");
    expect(html).toContain("3 messages");
  });
});
