interface ImportMetaEnv {
  readonly VITE_CONVEX_SITE_URL?: string
  readonly VITE_CONVEX_URL?: string
  readonly VITE_ORGANISATION_NAME?: string
  readonly VITE_ORGANISATION_LOGO_URL?: string
  readonly VITE_SPONSOR_SUPPORT_EMAIL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
