/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly ANALYTICS_ENABLED: boolean;
  readonly SW_BUILD: string;
}
