import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import { createPortalClientEnv } from "../../scripts/vite/clientEnv"

export default defineConfig(({ mode }) => {
  const loadedEnv = loadEnv(mode, process.cwd(), "VITE_")
  createPortalClientEnv({
    VITE_CONVEX_URL: loadedEnv.VITE_CONVEX_URL,
    VITE_CONVEX_SITE_URL: loadedEnv.VITE_CONVEX_SITE_URL,
  })

  return {
    plugins: [react(), tailwindcss()],
  }
})
