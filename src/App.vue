<script setup lang="ts">
import { computed } from 'vue'
import {
  PRIDE_PALETTES,
  STANDARD_PALETTES,
  VlBadge,
  VlButton,
  VlCalloutBanner,
  VlDivider,
  VlIcon,
  VlIconButton,
  VlSegmentedControl,
  VlShape,
  VlTag,
  useThemeMode,
  type SegmentOption,
  type SurfaceMode,
  type ThemePreference,
} from '@mizauka/valance-ui-vue'
import InteractiveWorkbenchPreview from '@/components/InteractiveWorkbenchPreview.vue'
import { LINKS, useSiteCopy } from '@/i18n'

const { lang, copy, toggleSiteLang } = useSiteCopy()

const {
  themePreference,
  resolvedTheme,
  paletteId,
  surfaceMode,
  accentScheme,
  setThemePreference,
  setPalette,
  setSurfaceMode,
  toggleTheme,
  toggleAccent,
} = useThemeMode()

const themeOptions = computed<SegmentOption<ThemePreference>[]>(() => [
  { value: 'light', label: copy.value.design.themes.light, icon: 'sun' },
  { value: 'dark', label: copy.value.design.themes.dark, icon: 'moon' },
  { value: 'system', label: copy.value.design.themes.system, icon: 'monitor' },
])

const surfaceOptions = computed<SegmentOption<SurfaceMode>[]>(() => [
  { value: 'monet', label: copy.value.design.surfaces.monet },
  { value: 'simple', label: copy.value.design.surfaces.simple },
  { value: 'oled', label: copy.value.design.surfaces.oled },
])

const featuredPalettes = computed(() => [
  ...STANDARD_PALETTES,
  ...PRIDE_PALETTES.slice(0, 4),
])

function openExternal(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div class="site-root">
    <!-- Sticky Flat Top Navigation -->
    <header class="site-header">
      <div class="site-container header-inner">
        <a href="#top" class="brand-link">
          <VlShape shape="clover-8" :size="22" fill="var(--accent-primary)" />
          <span class="brand-wordmark">VALENCE</span>
          <VlBadge tone="primary">{{ copy.hero.version }}</VlBadge>
        </a>

        <nav class="header-nav" aria-label="Primary">
          <a href="#features" class="nav-link">{{ copy.nav.features }}</a>
          <a href="#design" class="nav-link">{{ copy.nav.design }}</a>
          <a href="#platforms" class="nav-link">{{ copy.nav.platforms }}</a>
          <a href="#privacy" class="nav-link">{{ copy.nav.privacy }}</a>
          <a href="#ecosystem" class="nav-link">{{ copy.nav.ecosystem }}</a>
        </nav>

        <div class="header-actions">
          <VlButton size="sm" variant="outline" shape="pill" @click="toggleSiteLang">
            {{ lang === 'zh-CN' ? 'EN' : '中文' }}
          </VlButton>
          <VlIconButton
            :icon="resolvedTheme === 'dark' ? 'sun' : 'moon'"
            :title="resolvedTheme === 'dark' ? 'Light' : 'Dark'"
            variant="ghost"
            size="sm"
            @click="(e: MouseEvent) => toggleTheme(e)"
          />
          <VlButton
            size="sm"
            variant="primary"
            shape="pill"
            icon="external-link"
            @click="openExternal(LINKS.webApp)"
          >
            {{ copy.nav.launchWeb }}
          </VlButton>
        </div>
      </div>
    </header>

    <main id="top">
      <!-- Migration Notice Banner -->
      <section class="banner-section">
        <div class="site-container">
          <VlCalloutBanner tone="info" icon="info" :title="copy.migration.title">
            <p class="migration-copy">{{ copy.migration.body }}</p>
            <template #footer>
              <div class="migration-actions">
                <VlButton size="sm" variant="primary" shape="pill" icon="globe" @click="openExternal(LINKS.webApp)">
                  {{ copy.migration.webBtn }}
                </VlButton>
                <VlButton
                  size="sm"
                  variant="outline"
                  shape="pill"
                  icon="archive"
                  @click="openExternal(LINKS.legacyArchive)"
                >
                  {{ copy.migration.archiveBtn }}
                </VlButton>
              </div>
            </template>
          </VlCalloutBanner>
        </div>
      </section>

      <!-- Hero + Interactive Preview -->
      <section class="hero-section">
        <div class="site-container hero-grid">
          <div class="hero-copy">
            <div class="hero-eyebrow-row">
              <VlShape shape="soft-burst" :size="16" fill="var(--accent-primary)" />
              <span class="eyebrow-text">{{ copy.hero.eyebrow }}</span>
            </div>

            <h1 class="hero-title">
              <span>{{ copy.hero.titleLine1 }}</span>
              <br />
              <span class="hero-title-accent">{{ copy.hero.titleLine2 }}</span>
            </h1>

            <p class="hero-subtitle">{{ copy.hero.subtitle }}</p>

            <div class="hero-cta-row">
              <VlButton variant="primary" size="lg" shape="pill" icon="globe" @click="openExternal(LINKS.webApp)">
                {{ copy.hero.ctaWeb }}
              </VlButton>
              <VlButton
                variant="secondary"
                size="lg"
                shape="pill"
                icon="download"
                @click="openExternal(LINKS.releases)"
              >
                {{ copy.hero.ctaDownload }}
              </VlButton>
              <VlButton
                variant="outline"
                size="lg"
                shape="pill"
                icon="github"
                @click="openExternal(LINKS.flutterRepo)"
              >
                {{ copy.hero.ctaSource }}
              </VlButton>
            </div>

            <div class="hero-metrics">
              <div v-for="m in copy.hero.metrics" :key="m.label" class="hero-metric-cell">
                <div class="hero-metric-value">{{ m.value }}</div>
                <div class="hero-metric-label">{{ m.label }}</div>
              </div>
            </div>
          </div>

          <div class="hero-visual">
            <InteractiveWorkbenchPreview />
          </div>
        </div>
      </section>

      <VlDivider />

      <!-- Core Capabilities -->
      <section id="features" class="content-section">
        <div class="site-container">
          <div class="section-head">
            <span class="section-eyebrow">{{ copy.features.eyebrow }}</span>
            <h2 class="section-title">{{ copy.features.title }}</h2>
            <p class="section-subtitle">{{ copy.features.subtitle }}</p>
          </div>

          <div class="feature-grid">
            <article v-for="item in copy.features.items" :key="item.title" class="feature-card">
              <div class="feature-card-top">
                <div class="feature-icon-box">
                  <VlIcon :name="item.icon" :size="18" />
                </div>
                <VlTag size="sm">{{ item.badge }}</VlTag>
              </div>
              <h3 class="feature-title">{{ item.title }}</h3>
              <p class="feature-desc">{{ item.desc }}</p>
              <ul class="feature-bullets">
                <li v-for="bullet in item.highlights" :key="bullet">
                  <span class="bullet-square" />
                  <span>{{ bullet }}</span>
                </li>
              </ul>
            </article>
          </div>
        </div>
      </section>

      <VlDivider />

      <!-- Live Valance Design System Playground -->
      <section id="design" class="content-section section-tinted">
        <div class="site-container">
          <div class="section-head">
            <span class="section-eyebrow">{{ copy.design.eyebrow }}</span>
            <h2 class="section-title">{{ copy.design.title }}</h2>
            <p class="section-subtitle">{{ copy.design.subtitle }}</p>
          </div>

          <div class="playground-panel">
            <div class="playground-row">
              <div class="playground-group">
                <span class="playground-label">{{ copy.design.themeLabel }}</span>
                <VlSegmentedControl
                  :model-value="themePreference"
                  :options="themeOptions"
                  size="sm"
                  @select="(val, ev) => setThemePreference(val, ev)"
                />
              </div>

              <div class="playground-group">
                <span class="playground-label">{{ copy.design.surfaceLabel }}</span>
                <VlSegmentedControl
                  :model-value="surfaceMode"
                  :options="surfaceOptions"
                  size="sm"
                  @select="(val, ev) => setSurfaceMode(val, ev)"
                />
              </div>

              <div class="playground-group playground-swap">
                <span class="playground-label">&nbsp;</span>
                <VlButton
                  size="sm"
                  :variant="accentScheme === 'swapped' ? 'primary-soft' : 'outline'"
                  shape="pill"
                  icon="palette"
                  @click="(e: MouseEvent) => toggleAccent(e)"
                >
                  {{ copy.design.swapAccent }}
                </VlButton>
              </div>
            </div>

            <div class="palette-section">
              <span class="playground-label">{{ copy.design.paletteLabel }}</span>
              <div class="palette-grid">
                <button
                  v-for="pal in featuredPalettes"
                  :key="pal.id"
                  type="button"
                  class="palette-chip"
                  :class="{ 'is-active': paletteId === pal.id }"
                  @click="(e) => setPalette(pal.id, e)"
                >
                  <span class="palette-dots">
                    <span class="palette-dot" :style="{ background: pal.primaryHex }" />
                    <span class="palette-dot" :style="{ background: pal.secondaryHex }" />
                  </span>
                  <span class="palette-name">{{ pal.name }}</span>
                </button>
              </div>
            </div>

            <div class="playground-footer">
              <VlButton size="sm" variant="primary-soft" shape="pill" icon="code" @click="openExternal(LINKS.uiVueNpm)">
                {{ copy.design.uiDocsBtn }}
              </VlButton>
              <VlButton
                size="sm"
                variant="outline"
                shape="pill"
                icon="external-link"
                @click="openExternal('https://mizauka.github.io/ValanceUI/')"
              >
                {{ copy.design.uiDemoBtn }}
              </VlButton>
            </div>
          </div>
        </div>
      </section>

      <VlDivider />

      <!-- Multi-Platform Downloads -->
      <section id="platforms" class="content-section">
        <div class="site-container">
          <div class="section-head">
            <span class="section-eyebrow">{{ copy.platforms.eyebrow }}</span>
            <h2 class="section-title">{{ copy.platforms.title }}</h2>
            <p class="section-subtitle">{{ copy.platforms.subtitle }}</p>
          </div>

          <div class="platform-grid">
            <article v-for="plat in copy.platforms.items" :key="plat.id" class="platform-card">
              <div class="platform-top">
                <div class="platform-icon-circle">
                  <VlIcon :name="plat.icon" :size="20" />
                </div>
                <VlBadge :tone="plat.statusTone">{{ plat.status }}</VlBadge>
              </div>
              <h3 class="platform-name">{{ plat.name }}</h3>
              <div class="platform-arch">{{ plat.arch }}</div>
              <p class="platform-desc">{{ plat.desc }}</p>
              <div class="platform-cta">
                <VlButton
                  :variant="plat.id === 'web' ? 'primary' : 'outline'"
                  shape="pill"
                  size="sm"
                  :icon="plat.id === 'web' ? 'external-link' : 'download'"
                  @click="openExternal(plat.href)"
                >
                  {{ plat.ctaLabel }}
                </VlButton>
              </div>
            </article>
          </div>
        </div>
      </section>

      <VlDivider />

      <!-- Privacy by Design -->
      <section id="privacy" class="content-section section-tinted">
        <div class="site-container">
          <div class="section-head">
            <span class="section-eyebrow">{{ copy.privacy.eyebrow }}</span>
            <h2 class="section-title">{{ copy.privacy.title }}</h2>
            <p class="section-subtitle">{{ copy.privacy.subtitle }}</p>
          </div>

          <div class="privacy-grid">
            <div v-for="card in copy.privacy.cards" :key="card.title" class="privacy-card">
              <div class="privacy-icon-row">
                <VlIcon :name="card.icon" :size="20" />
                <h3>{{ card.title }}</h3>
              </div>
              <p>{{ card.body }}</p>
            </div>
          </div>
        </div>
      </section>

      <VlDivider />

      <!-- Open-Source Modular Ecosystem -->
      <section id="ecosystem" class="content-section">
        <div class="site-container">
          <div class="section-head">
            <span class="section-eyebrow">{{ copy.ecosystem.eyebrow }}</span>
            <h2 class="section-title">{{ copy.ecosystem.title }}</h2>
            <p class="section-subtitle">{{ copy.ecosystem.subtitle }}</p>
          </div>

          <div class="repo-grid">
            <a
              v-for="repo in copy.ecosystem.repos"
              :key="repo.name"
              :href="repo.href"
              target="_blank"
              rel="noopener noreferrer"
              class="repo-card"
            >
              <div class="repo-top">
                <span class="repo-name">{{ repo.name }}</span>
                <VlTag size="sm">{{ repo.license }}</VlTag>
              </div>
              <div class="repo-pkg">{{ repo.packageName }} · {{ repo.role }}</div>
              <p class="repo-desc">{{ repo.desc }}</p>
              <div class="repo-link-row">
                <span>GitHub</span>
                <VlIcon name="arrow-right" :size="14" />
              </div>
            </a>
          </div>
        </div>
      </section>

      <!-- Harm-Reduction & Medical Disclaimer -->
      <section class="disclaimer-section">
        <div class="site-container">
          <VlCalloutBanner tone="warning" icon="warning" :title="copy.disclaimer.title">
            <p class="disclaimer-copy">{{ copy.disclaimer.body }}</p>
          </VlCalloutBanner>
        </div>
      </section>
    </main>

    <!-- Footer -->
    <footer class="site-footer">
      <div class="site-container footer-inner">
        <div class="footer-credits">
          <div class="footer-credits-title">{{ copy.footer.creditsTitle }}</div>
          <p class="footer-credits-text">{{ copy.footer.creditsText }}</p>
        </div>

        <VlDivider />

        <div class="footer-bottom">
          <div class="footer-brand">
            <VlShape shape="clover-8" :size="16" fill="var(--accent-primary)" />
            <span>The Valence Project · GPL-3.0 / MIT / CC BY-SA 4.0</span>
          </div>
          <div class="footer-links">
            <a :href="LINKS.flutterRepo" target="_blank" rel="noopener noreferrer">ValanceFlutter</a>
            <a :href="LINKS.uiVueNpm" target="_blank" rel="noopener noreferrer">{{ copy.footer.builtWith }}</a>
            <a :href="LINKS.legacyArchive" target="_blank" rel="noopener noreferrer">{{ copy.footer.legacyLabel }}</a>
          </div>
        </div>
      </div>
    </footer>
  </div>
</template>
