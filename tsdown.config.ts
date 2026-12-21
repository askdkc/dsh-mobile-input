import { readFileSync } from 'node:fs'
import { defineConfig } from 'tsdown'

const manifest = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { name: string }

/**
 * The public name the client module loader keys this bundle by.
 *
 * A dynamic Client bundle is not an ES module: the composed `/plugins` script
 * runs it as a classic script and reads nothing from it. It must register its
 * factory through `window.__ModuleLoader__.load`, and the id has to equal the
 * package name, because that name is what `dsh.client` rows and the loader's
 * own manifest address.
 */
const id = JSON.stringify(manifest.name)

export default defineConfig([
  {
    entry: ['src/index.ts'],
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    dts: false,
    clean: true,
    outExtensions: () => ({ js: '.js' }),
  },
  {
    entry: { client: 'src/client/index.ts' },
    outDir: 'lib',
    // CommonJS, not ESM: the envelope below supplies `module` and `exports`,
    // which is the shape the loader's factory contract expects.
    format: ['cjs'],
    platform: 'browser',
    dts: false,
    clean: false,
    sourcemap: true,
    outExtensions: () => ({ js: '.js' }),
    // Anything the platform does not provide stays inlined; the composer
    // service arrives through `ctx`, never through an import.
    deps: { neverBundle: ['@deepseek-ai/cordis'] },
    banner: `window.__ModuleLoader__.load({ id: ${id}, factory: (require) => { var module = { exports: {} }; var exports = module.exports;`,
    footer: 'return module.exports; } });',
  },
])
