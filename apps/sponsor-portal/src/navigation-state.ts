import { useEffect, useState } from "react"

function currentPath() {
  return window.location.pathname.replace(/\/+$/, "") || "/"
}

export function navigate(path: string, replace = false) {
  window.history[replace ? "replaceState" : "pushState"]({}, "", path)
  window.dispatchEvent(new PopStateEvent("popstate"))
}

export function usePathname() {
  const [pathname, setPathname] = useState(currentPath)
  useEffect(() => {
    const update = () => {
      setPathname(currentPath())
    }
    window.addEventListener("popstate", update)
    return () => {
      window.removeEventListener("popstate", update)
    }
  }, [])
  return pathname
}
