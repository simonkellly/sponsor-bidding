import { builtInThemes } from "@si/ui/theme-constants"
import { Button } from "@si/ui/button"
import { useTheme } from "./theme-provider"

export function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const current =
    builtInThemes.find((option) => option.value === theme) ?? builtInThemes[0]
  const CurrentIcon = current.icon

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={() => {
        const index = builtInThemes.findIndex(
          (option) => option.value === theme
        )
        const next = builtInThemes[(index + 1) % builtInThemes.length]
        setTheme(next.value)
      }}
    >
      <CurrentIcon className="size-4" />
      <span className="sr-only">Theme: {current.label}</span>
    </Button>
  )
}
