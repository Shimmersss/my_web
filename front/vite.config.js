import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants } from 'node:zlib'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { NaiveUiResolver } from 'unplugin-vue-components/resolvers'
import { stationBundleAudit } from './scripts/check-station-bundle.mjs'

// Citation.js ships Node URL importers even when only its text parsers are
// requested. The browser build never imports their HTTP clients.
const offlineOnly = fileURLToPath(new URL('./src/views/Publications/localOnly.js', import.meta.url))

// The heavyweight, separately maintained originals need not be present in a
// clean checkout. Advertise the extra resolution only for complete sets.
const variants = JSON.parse(fs.readFileSync(new URL('./src/data/moonlitVariants.json', import.meta.url), 'utf8'))
const originals = variants.cards.filter(card => {
  const base = new URL('./public' + card.viewerUrl.split('?')[0], import.meta.url)
  return ['card-config.json', 'assets/background.png', 'assets/subject.png', 'assets/effects.png', 'assets/text.png', 'assets/lineart.png']
    .every(file => fs.existsSync(new URL(file, base)))
}).map(card => card.variantId)

export default defineConfig({
  define: { __MOON_ORIGINALS__: JSON.stringify(originals) },
  plugins: [
    vue(),
    stationBundleAudit(),
    {
      name: 'precompress-public-bundles',
      apply: 'build',
      // Read final bytes, including Vite's resolved asset URLs. Never precompress HTML,
      // range media, private data or files outside the generated assets directory.
      writeBundle(output, bundle) {
        for (const name of Object.keys(bundle)) {
          if (!/^assets\/[\w.-]+-[\w-]{8}\.(js|css)$/.test(name)) continue
          const file = path.join(output.dir, name)
          const input = fs.readFileSync(file)
          if (input.length < 4096) continue
          const packed = brotliCompressSync(input, { params: {
            [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
            [constants.BROTLI_PARAM_QUALITY]: 9
          } })
          if (packed.length < input.length) fs.writeFileSync(file + '.br', packed)
        }
      }
    },
    {
      name: 'reading-licenses',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'licenses/NotoSerifSC-LICENSE.txt',
          source: fs.readFileSync(new URL('./src/assets/fonts/NotoSerifSC-LICENSE.txt', import.meta.url))
        })
        const license = file => fs.readFileSync(new URL('./node_modules/' + file, import.meta.url), 'utf8')
        this.emitFile({
          type: 'asset',
          fileName: 'licenses/bibliography.txt',
          source: [
            'Citation.js (core, plugin-bibtex, plugin-ris, name, date)',
            license('@citation-js/core/LICENSE.md'), 'moo', license('moo/LICENSE')
          ].join('\n\n')
        })
        // Astronomy Engine includes its MIT notice at the start of the ESM file.
        const astronomy = license('astronomy-engine/esm/astronomy.js').split('*/', 1)[0]
        if (!astronomy.includes('MIT License') || !/THE\s+SOFTWARE\.$/.test(astronomy.trim())) {
          this.error('Verify the Astronomy Engine license before shipping')
        }
        const localTools = ['mind-elixir', 'ts-fsrs', 'wavesurfer.js', 'matter-js', 'headbreaker', 'chess.js', 'simplex-noise']
        this.emitFile({
          type: 'asset', fileName: 'licenses/station-tools.txt',
          source: [
            ...localTools.map(name => name + '\n' + license(name + '/LICENSE')),
            'astronomy-engine\n' + astronomy.slice(astronomy.indexOf('MIT License')).trim()
          ].join('\n\n')
        })
        this.emitFile({
          type: 'asset', fileName: 'licenses/hyg.json',
          source: fs.readFileSync(new URL('./src/views/Observatory/hyg.json', import.meta.url))
        })
      }
    },
    {
      name: 'pdfjs-local-resources',
      apply: 'build',
      // PDF.js requests only the maps and fallback fonts the active page needs.
      // Keep these optional source files (including licenses) on the same origin.
      generateBundle() {
        const pdf = new URL('./node_modules/pdfjs-dist/', import.meta.url)
        const { version } = JSON.parse(fs.readFileSync(new URL('package.json', pdf), 'utf8'))
        for (const folder of ['cmaps', 'standard_fonts']) {
          const dir = new URL(folder + '/', pdf)
          for (const file of fs.readdirSync(dir)) {
            if (!/^(?:[\w.-]+\.(?:bcmap|pfb|ttf)|LICENSE[\w-]*)$/.test(file)) continue
            this.emitFile({
              type: 'asset',
              fileName: `assets/pdfjs-${version}/${folder}/${file}`,
              source: fs.readFileSync(new URL(file, dir))
            })
          }
        }
      }
    },
    AutoImport({
      imports: [
        'vue',
        'vue-router',
        'pinia',
        {
          'naive-ui': [
            'useDialog',
            'useMessage',
            'useNotification',
            'useLoadingBar'
          ]
        }
      ]
    }),
    Components({
      resolvers: [NaiveUiResolver()]
    })
  ],
  resolve: {
    alias: {
      '@': '/src',
      'node-fetch': offlineOnly,
      'sync-fetch': offlineOnly
    }
  },
  css: {
    preprocessorOptions: { scss: { api: 'modern-compiler' } }
  },
  build: {
    rollupOptions: {
      output: {
        // Keep the shared deck together without pulling its transitive
        // dependencies or lazy depth renderer into the initial route.
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (id.includes('/src/') && (
            /\/components\/matchmaking\/(?:TarotHoloCard|MoonlitCardArtwork)\.vue/.test(id) ||
            /\/data\/(?:moonlitDeck\.js|moonlitVariants\.json)$/.test(id) ||
            /\/components\/moon\/(?:effects\/(?:scores|motifs)\.js|depth\/optics\.json)$/.test(id)
          )) return 'moon-cards'
          if (/\/node_modules\/(?:@vue|vue|vue-router|pinia)\//.test(id)) return 'vue-runtime'
          // Shared SVGs would otherwise become dozens of individual requests on cold routes.
          if (id.includes('/node_modules/@vicons/')) return 'icons'
        }
      }
    }
  },
  server: {
    port: 3000,
    open: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true
      }
    }
  }
})
