import { ConvexProvider, ConvexReactClient } from "convex/react"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { Toaster } from "sonner"
import { App } from "./app"
import { portalConfig } from "./config"
import { ThemeProvider } from "./theme-provider"
import "@si/ui/theme.css"

const root = document.getElementById("root")
if (root === null) throw new Error("Root element not found.")

const convex = new ConvexReactClient(portalConfig.convexUrl)
createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <ConvexProvider client={convex}>
        <App />
        <Toaster richColors />
      </ConvexProvider>
    </ThemeProvider>
  </StrictMode>
)
