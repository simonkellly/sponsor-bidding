import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import { createStandaloneAdminClientEnv } from "../../scripts/vite/clientEnv"

export default defineConfig(({ mode }) => {
  const loadedEnv = loadEnv(mode, process.cwd(), "VITE_")
  createStandaloneAdminClientEnv({
    VITE_CONVEX_URL: loadedEnv.VITE_CONVEX_URL,
  })

  return {
    plugins: [react(), tailwindcss()],
  }
})
