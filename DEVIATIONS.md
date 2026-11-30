# Deviations

- **No packaged server functions.** SPEC asks for a `setLocale` server function and a loader helper. Start's compiler only splits `createServerFn` calls in application source; a factory shipped from `node_modules` (tried: `createGenericTranslationServerFns`) was left in the client bundle, so it was removed. The package ships plain helpers (`loadGenericTranslation`, cookie helpers) and the README shows the two ~8-line server functions to put in the app. `GenericTranslationProvider` takes the setter as `onSetLocale`.
- `loadGenericTranslation()` returns `{ locale, defaultLocale, locales, direction, translations }` (a superset of `{ locale, translations }`) so it can be passed straight to `<GenericTranslationProvider loaderData>`.
- `LocalizedLink` is an addition (needed when using locale-prefixed routes).
- `@tanstack/react-start` is an optional peer: only the app's own server functions import it.
