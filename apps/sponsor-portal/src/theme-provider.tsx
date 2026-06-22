/* oxlint-disable react/only-export-components */
import * as React from "react"
import { useCallback, useEffect, useMemo, useState } from "react"

const THEME_VALUES = ["dark", "light", "system"] as const
const THEME_VALUE_SET = new Set<string>(THEME_VALUES)

type Theme = (typeof THEME_VALUES)[number]
type ResolvableTheme = Exclude<Theme, "system">

interface ThemeProviderState {
  theme: Theme
  setTheme: (theme: Theme) => void
}

const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)"
const ThemeContext = React.createContext<ThemeProviderState | undefined>(
  undefined
)

function isTheme(value: string | null): value is Theme {
  return value !== null && THEME_VALUE_SET.has(value)
}

function getSystemTheme(): ResolvableTheme {
  return window.matchMedia(COLOR_SCHEME_QUERY).matches ? "dark" : "light"
}

export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = "theme",
}: {
  children: React.ReactNode
  defaultTheme?: Theme
  storageKey?: string
}) {
  const [theme, setThemeState] = useState<Theme>(() => {
    const storedTheme = localStorage.getItem(storageKey)
    if (isTheme(storedTheme)) return storedTheme
    return defaultTheme
  })

  const setTheme = useCallback(
    (nextTheme: Theme) => {
      localStorage.setItem(storageKey, nextTheme)
      setThemeState(nextTheme)
    },
    [storageKey]
  )

  const applyTheme = useCallback((nextTheme: Theme) => {
    const root = document.documentElement
    const resolvedTheme = nextTheme === "system" ? getSystemTheme() : nextTheme
    root.classList.remove("light", "dark")
    root.classList.add(resolvedTheme)
  }, [])

  useEffect(() => {
    applyTheme(theme)
    if (theme !== "system") return undefined
    const mediaQuery = window.matchMedia(COLOR_SCHEME_QUERY)
    const handleChange = () => {
      applyTheme("system")
    }
    mediaQuery.addEventListener("change", handleChange)
    return () => {
      mediaQuery.removeEventListener("change", handleChange)
    }
  }, [theme, applyTheme])

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme])

  return <ThemeContext value={value}>{children}</ThemeContext>
}

export function useTheme() {
  const context = React.use(ThemeContext)
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider")
  }
  return context
}
