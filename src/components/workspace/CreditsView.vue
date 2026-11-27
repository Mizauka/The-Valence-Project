<script setup lang="ts">
import { VlIcon, VlScrollArea } from '@valance-ui/vue'
import { useTvpI18n } from '../../i18n'

withDefaults(
  defineProps<{
    inSheet?: boolean
    inSidebar?: boolean
  }>(),
  {
    inSheet: false,
    inSidebar: false,
  },
)

const { t } = useTvpI18n()
</script>

<template>
  <div class="credits-shell shape-rect" :class="{ 'is-sidebar-shell': inSidebar }">
    <div v-if="inSidebar" class="panel-header shape-rect">
      <span class="panel-title">{{ t.credits.title }}</span>
      <span class="panel-badge shape-pill">CREDITS</span>
    </div>

    <component :is="inSidebar ? VlScrollArea : 'div'" :class="inSidebar ? 'pane-scroll' : 'credits-plain-host'">
      <div class="credits-view" :class="{ 'in-sheet': inSheet, 'in-sidebar': inSidebar }">
        <div v-if="!inSheet && !inSidebar" class="view-header shape-rect">
          <div class="view-title-group">
            <span class="view-accent shape-rect" />
            <h2 class="view-title">{{ t.credits.title }}</h2>
          </div>
          <span class="view-sub shape-pill">{{ t.credits.badge }}</span>
        </div>

    <div class="intro-callout shape-rect">
      <VlIcon name="heart" :size="15" style="color: var(--accent-primary); flex-shrink: 0" />
      <p class="intro-text">{{ t.credits.intro }}</p>
    </div>

    <section class="credits-section">
      <div class="section-head">
        <span class="section-bar primary shape-rect" />
        <h3 class="section-title">{{ t.credits.sectionPharm }}</h3>
      </div>

      <div class="cards-grid">
        <article v-for="item in t.credits.pharmacologicSources" :key="item.id" class="credit-card shape-rect">
          <div class="card-top">
            <div>
              <h4 class="card-title">{{ item.title }}</h4>
              <div class="card-sub">{{ item.subtitle }}</div>
            </div>
            <a
              v-if="item.url"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              class="ext-pill shape-pill"
            >
              <span>{{ t.credits.visitBtn }}</span>
              <VlIcon name="external-link" :size="11" />
            </a>
          </div>
          <p class="card-desc">{{ item.description }}</p>
          <div class="tag-row">
            <span v-for="tag in item.tags" :key="tag" class="tag-chip shape-pill">{{ tag }}</span>
          </div>
        </article>
      </div>
    </section>

    <section class="credits-section">
      <div class="section-head">
        <span class="section-bar secondary shape-rect" />
        <h3 class="section-title">{{ t.credits.sectionOss }}</h3>
      </div>

      <div class="cards-grid">
        <article v-for="item in t.credits.openSourcePackages" :key="item.id" class="credit-card shape-rect">
          <div class="card-top">
            <div>
              <h4 class="card-title">{{ item.title }}</h4>
              <div class="card-sub">{{ item.subtitle }}</div>
            </div>
            <a
              v-if="item.url"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              class="ext-pill shape-pill"
            >
              <span>{{ t.credits.homeBtn }}</span>
              <VlIcon name="external-link" :size="11" />
            </a>
          </div>
          <p class="card-desc">{{ item.description }}</p>
          <div class="tag-row">
            <span v-for="tag in item.tags" :key="tag" class="tag-chip secondary shape-pill">{{ tag }}</span>
          </div>
        </article>
      </div>
    </section>

        <div class="disclaimer-box shape-rect">
          <VlIcon name="info" :size="14" style="color: var(--accent-secondary-text); flex-shrink: 0" />
          <p class="disclaimer-text">{{ t.credits.disclaimer }}</p>
        </div>
      </div>
    </component>
  </div>
</template>

<style scoped>
.credits-shell.is-sidebar-shell {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-surface);
  overflow: hidden;
  user-select: none;
}

.panel-header {
  height: 40px;
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--pane-pad);
}

.panel-title {
  font-size: var(--ui-font-md);
  font-weight: 800;
  letter-spacing: 0.05em;
  color: var(--text-primary);
}

.panel-badge {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 2px 9px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.pane-scroll {
  flex: 1;
  min-height: 0;
}

.credits-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.credits-view.in-sidebar {
  gap: 12px;
  padding: 4px var(--pane-pad) calc(24px + env(safe-area-inset-bottom, 0px)) var(--pane-pad);
}

.credits-view.in-sidebar .cards-grid {
  grid-template-columns: 1fr;
}

.view-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 2px solid var(--accent-primary);
}

.view-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.view-accent {
  width: 6px;
  height: 18px;
  background-color: var(--accent-primary);
}

.view-title {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: var(--text-primary);
}

.view-sub {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 2px 10px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.intro-callout {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  border-left: 3px solid var(--accent-primary);
}

.intro-text {
  margin: 0;
  font-size: var(--ui-font-md);
  line-height: 1.65;
  color: var(--text-secondary);
}

.credits-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.section-bar {
  width: 4px;
  height: 14px;
}

.section-bar.primary {
  background-color: var(--accent-primary);
}

.section-bar.secondary {
  background-color: var(--accent-secondary);
}

.section-title {
  margin: 0;
  font-size: var(--ui-font-base);
  font-weight: 800;
  color: var(--text-primary);
}

.cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 10px;
}

.credit-card {
  padding: 12px 14px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.card-title {
  margin: 0;
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-primary);
}

.card-sub {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  margin-top: 2px;
}

.ext-pill {
  height: 22px;
  padding: 0 9px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--ui-font-xs);
  font-weight: 700;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  text-decoration: none;
  flex-shrink: 0;
  transition: background-color 0.16s var(--ease-standard), color 0.16s var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .ext-pill:hover {
    background-color: var(--accent-primary);
    color: var(--accent-primary-ink);
  }
}

.card-desc {
  margin: 0;
  font-size: var(--ui-font-sm);
  line-height: 1.65;
  color: var(--text-secondary);
  flex: 1;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.tag-chip {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 1px 8px;
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.tag-chip.secondary {
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.disclaimer-box {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  background-color: var(--bg-activity);
  border-left: 3px solid var(--accent-secondary);
}

.disclaimer-text {
  margin: 0;
  font-size: var(--ui-font-xs);
  line-height: 1.65;
  color: var(--text-muted);
}
</style>
