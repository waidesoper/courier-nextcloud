import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import type { Rule } from 'postcss'
import { defineConfig } from 'vite'

const root = import.meta.dirname
const ROOT_SELECTOR = '#courier-root.courier-app'

/**
 * Nextcloud loads its global server.css ahead of app styles and its button/input rules have higher
 * specificity than a plain class, so scope every app selector to the Courier root. The print sheet
 * and drag ghost live directly on document.body, so their rules stay global.
 */
const scopeCourierCss = {
  postcssPlugin: 'scope-courier-css',
  Rule(rule: Rule) {
    const parent = rule.parent as { type?: string; name?: string } | undefined
    if (parent?.type === 'atrule' && /keyframes$/i.test(parent.name ?? '')) return
    rule.selectors = rule.selectors.map((selector) => {
      const trimmed = selector.trim()
      if (
        trimmed.startsWith(ROOT_SELECTOR) ||
        trimmed.startsWith(':root') ||
        trimmed.startsWith('.print-sheet') ||
        trimmed.startsWith('.drag-ghost') ||
        trimmed === 'html' ||
        trimmed === 'body' ||
        trimmed.startsWith('body >')
      ) {
        return selector
      }
      return `${ROOT_SELECTOR} ${trimmed}`
    })
  }
}

/**
 * Nextcloud build: one classic script (`js/courier-app.js`) and one stylesheet
 * (`css/courier-app-v2.css`), loaded by the app template through `Util::addScript` / `Util::addStyle`.
 * The script is an IIFE so it runs as a plain `<script>` without module loading.
 */
export default defineConfig({
  base: './',
  publicDir: false,
  resolve: {
    alias: {
      '@shared': resolve(root, 'src/shared'),
      '@': resolve(root, 'src/renderer/src')
    }
  },
  plugins: [react()],
  css: {
    postcss: {
      plugins: [scopeCourierCss]
    }
  },
  build: {
    outDir: 'build',
    emptyOutDir: true,
    target: 'es2022',
    cssCodeSplit: false,
    rollupOptions: {
      input: resolve(root, 'src/renderer/src/main.tsx'),
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'courier-app.js',
        assetFileNames: (asset) =>
          asset.names?.some((name) => name.endsWith('.css')) ? 'courier-app-v2.css' : 'assets/[name][extname]'
      }
    }
  }
})
