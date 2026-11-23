// Everything from @loqua/react (same names; the CLI treats this package like @loqua/react),
// except LoquaProvider, which is replaced by the server-driven one below.
export {
  T,
  Var,
  Num,
  Currency,
  DateTime,
  RelativeTime,
  Plural,
  Branch,
  LocaleSelector,
  useLoqua,
  useDictionary,
  useLocale,
  useSetLocale,
  useLocales,
  useLocaleProperties,
  useLocaleDirection,
  useLoquaContext,
  LoquaContext,
  serializeChildren,
  localizePath,
} from "@loqua/react";
export type {
  TProps,
  LocaleSelectorProps,
  TranslationMap,
  LoquaContextValue,
  VarProps,
  NumProps,
  CurrencyProps,
  DateTimeProps,
  RelativeTimeProps,
  PluralProps,
  BranchProps,
  Dictionary,
  DictionaryLeaf,
  DictionaryFunction,
  TranslateFunction,
  MessageValues,
  LocaleProperties,
} from "@loqua/react";

export { LoquaProvider, LocalizedLink } from "./provider";
export type { LoquaProviderProps, LoquaLoaderData } from "./provider";

export {
  LOCALE_COOKIE,
  allLocales,
  parseCookieHeader,
  serializeLocaleCookie,
  resolveLocale,
  resolveLocaleDetailed,
  stripLocalePrefix,
  localizeHref,
  getHtmlAttributes,
  createLocaleRewrite,
} from "./locale";
export type {
  LocaleConfig,
  LocalePrefix,
  LocaleCookieOptions,
  LocaleRewrite,
  LocaleSource,
  RequestLike,
  ResolvedLocale,
} from "./locale";
