// Everything from @generic-translation/react (same names; the CLI treats this package like @generic-translation/react),
// except GenericTranslationProvider, which is replaced by the server-driven one below.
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
  useGenericTranslation,
  useDictionary,
  useLocale,
  useSetLocale,
  useLocales,
  useLocaleProperties,
  useLocaleDirection,
  useGenericTranslationContext,
  GenericTranslationContext,
  serializeChildren,
  localizePath,
} from "@generic-translation/react";
export type {
  TProps,
  LocaleSelectorProps,
  TranslationMap,
  GenericTranslationContextValue,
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
} from "@generic-translation/react";

export { GenericTranslationProvider, LocalizedLink } from "./provider";
export type { GenericTranslationProviderProps, GenericTranslationLoaderData } from "./provider";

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
