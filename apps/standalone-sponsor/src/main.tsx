import { ConvexAuthProvider } from "@convex-dev/auth/react"
import { ConvexReactClient } from "convex/react"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { Toaster } from "sonner"
import { App } from "./app"
import { config } from "./config"
import "@si/ui/theme.css"

const root = document.getElementById("root")
if (root === null) throw new Error("Root element not found.")
const convex = new ConvexReactClient(config.convexUrl)
createRoot(root).render(
  <StrictMode>
    <ConvexAuthProvider client={convex}>
      <App />
      <Toaster richColors />
    </ConvexAuthProvider>
  </StrictMode>
)
