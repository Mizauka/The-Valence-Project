import {
  configureThemeMode,
  useThemeMode as useValanceThemeMode,
  type ThemePreference,
  type ResolvedTheme,
  type AccentScheme,
} from '@valance-ui/vue'

export type { ThemePreference, ResolvedTheme, AccentScheme }

const VALENCE_THEME_OPTIONS = {
  themeStorageKey: 'valence-theme-preference',
  accentStorageKey: 'valence-accent-scheme',
  syncMetaThemeColor: true,
} as const

configureThemeMode(VALENCE_THEME_OPTIONS)

export function useThemeMode() {
  return useValanceThemeMode(VALENCE_THEME_OPTIONS)
}
