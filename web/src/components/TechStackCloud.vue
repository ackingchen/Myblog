<script setup>
import { Icon } from '@iconify/vue'
import html5 from '@iconify-icons/devicon/html5.js'
import vuejs from '@iconify-icons/devicon/vuejs.js'
import javascript from '@iconify-icons/devicon/javascript.js'
import css3 from '@iconify-icons/devicon/css3.js'
import python from '@iconify-icons/devicon/python.js'
import java from '@iconify-icons/devicon/java.js'
import csharp from '@iconify-icons/devicon/csharp.js'
import git from '@iconify-icons/devicon/git.js'
import github from '@iconify-icons/devicon/github.js'
import pycharm from '@iconify-icons/devicon/pycharm.js'
import intellij from '@iconify-icons/devicon/intellij.js'
import cplusplus from '@iconify-icons/devicon/cplusplus.js'
import typescript from '@iconify-icons/devicon/typescript.js'
import mysql from '@iconify-icons/devicon/mysql.js'
import datagrip from '@iconify-icons/devicon/datagrip.js'
import nodejs from '@iconify-icons/devicon/nodejs.js'
import visualStudio from '@iconify-icons/logos/visual-studio.js'
import visualStudioCode from '@iconify-icons/logos/visual-studio-code.js'

const techStack = [
  { slug: 'html', label: 'HTML', icon: html5 },
  { slug: 'vue', label: 'Vue', icon: vuejs },
  { slug: 'javascript', label: 'JavaScript', icon: javascript },
  { slug: 'css', label: 'CSS', icon: css3 },
  { slug: 'python', label: 'Python', icon: python },
  { slug: 'java', label: 'Java', icon: java },
  { slug: 'c-sharp', label: 'C#', icon: csharp },
  { slug: 'git', label: 'Git', icon: git },
  { slug: 'github', label: 'GitHub', icon: github },
  { slug: 'pycharm', label: 'PyCharm', icon: pycharm },
  { slug: 'idea', label: 'IntelliJ IDEA', icon: intellij },
  { slug: 'visual-studio', label: 'Visual Studio', icon: visualStudio },
  { slug: 'visual-studio-code', label: 'Visual Studio Code', icon: visualStudioCode },
  { slug: 'c-plus-plus', label: 'C++', icon: cplusplus },
  { slug: 'typescript', label: 'TypeScript', icon: typescript },
  { slug: 'mysql', label: 'MySQL', icon: mysql },
  { slug: 'datagrip', label: 'DataGrip', icon: datagrip },
  { slug: 'nodejs', label: 'Node.js', icon: nodejs },
]

function repeatItems(items) {
  return Array.from({ length: 3 }, () => items).flat()
}

const marqueeRows = [
  { direction: 'left', items: techStack.slice(0, 5) },
  { direction: 'right', items: techStack.slice(5, 10) },
  { direction: 'left', items: techStack.slice(10, 14) },
  { direction: 'right', items: techStack.slice(14) },
].map((row) => ({ ...row, loopItems: repeatItems(row.items) }))
</script>

<template>
  <section class="tech-stack-cloud" aria-label="技术栈图标" data-tech-cloud>
    <div
      v-for="row in marqueeRows"
      :key="row.items[0].slug"
      class="tech-stack-cloud__row"
      :data-tech-row="row.direction"
    >
      <div class="tech-stack-cloud__track" :class="`tech-stack-cloud__track--${row.direction}`">
        <ul
          v-for="copy in 2"
          :key="copy"
          class="tech-stack-cloud__set"
          data-tech-loop-set
          :aria-hidden="copy === 2 ? 'true' : undefined"
        >
          <li
            v-for="(tech, index) in row.loopItems"
            :key="`${copy}-${index}-${tech.slug}`"
            class="tech-stack-cloud__item"
            :data-tech-icon="copy === 1 && index < row.items.length ? tech.slug : null"
            :aria-hidden="copy === 2 || index >= row.items.length ? 'true' : undefined"
            :aria-label="copy === 1 && index < row.items.length ? tech.label : null"
          >
            <Icon :icon="tech.icon" aria-hidden="true" />
            <span>{{ tech.label }}</span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tech-stack-cloud {
  display: grid;
  gap: .625rem;
  width: 100%;
  overflow: hidden;
  padding: .75rem 0;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--glass-bg-2) 68%, transparent);
  box-shadow: var(--glass-shadow), var(--glass-sheen);
  backdrop-filter: blur(1rem) saturate(1.15);
  -webkit-backdrop-filter: blur(1rem) saturate(1.15);
}

.tech-stack-cloud__row {
  width: 100%;
  overflow: hidden;
}

.tech-stack-cloud__track {
  display: flex;
  width: max-content;
}

.tech-stack-cloud__track--left { animation: tech-stack-scroll-left 20s linear infinite; }
.tech-stack-cloud__track--right { animation: tech-stack-scroll-right 22s linear infinite; }

.tech-stack-cloud__set {
  display: flex;
  flex: none;
  align-items: center;
  gap: .625rem;
  margin: 0;
  padding: 0 .625rem;
  list-style: none;
}

.tech-stack-cloud__item {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: .45rem;
  min-width: 7.25rem;
  min-height: 2.75rem;
  padding: .5rem .75rem;
  border: 1px solid color-mix(in srgb, var(--glass-border) 82%, var(--blue-200));
  border-radius: .5rem;
  background: color-mix(in srgb, var(--glass-bg) 82%, transparent);
  box-shadow: 0 .25rem .75rem rgba(20, 72, 155, .1);
  color: var(--ink-2);
  font-size: .8125rem;
  line-height: 1;
  white-space: nowrap;
}

.tech-stack-cloud__item :deep(svg) {
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
}

.tech-stack-cloud:hover .tech-stack-cloud__track,
.tech-stack-cloud:focus-within .tech-stack-cloud__track { animation-play-state: paused; }

@keyframes tech-stack-scroll-left {
  from { transform: translateX(0); }
  to { transform: translateX(-50%); }
}

@keyframes tech-stack-scroll-right {
  from { transform: translateX(-50%); }
  to { transform: translateX(0); }
}

@media (min-width: 48rem) {
  .tech-stack-cloud { gap: .75rem; padding: .875rem 0; }
  .tech-stack-cloud__set { gap: .75rem; padding-inline: .75rem; }
  .tech-stack-cloud__item { min-width: 8.25rem; min-height: 3rem; padding: .625rem .875rem; font-size: .875rem; }
  .tech-stack-cloud__item :deep(svg) { width: 1.65rem; height: 1.65rem; }
}

@media (prefers-reduced-motion: reduce) {
  .tech-stack-cloud__row { overflow-x: auto; }
  .tech-stack-cloud__track { animation: none; }
}
</style>
