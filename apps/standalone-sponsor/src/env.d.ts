interface ImportMetaEnv {
  readonly VITE_CONVEX_URL?: string
  readonly VITE_ORGANISATION_NAME?: string
  readonly VITE_SPONSOR_CURRENCY?: string
  readonly VITE_SPONSOR_INCREMENT_BRACKETS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
