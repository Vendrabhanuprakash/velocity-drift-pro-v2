import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import playgamaBridge from '@playgama/bridge/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

const projectDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      playgamaBridge({ mode: 'local' }),
      react(),
      tailwindcss(),
      {
        name: 'copy-runtime-license-notices',
        apply: 'build',
        closeBundle(): void {
          // AI Studio stores reference screenshots and abandoned source snippets here.
          // They are not runtime assets and must not bloat the Playgama package.
          rmSync(path.resolve(projectDir, 'dist', 'assets', 'aistudio'), { recursive: true, force: true });
          const licenseDir = path.resolve(projectDir, 'dist', 'LICENSES');
          const licenses = [
            ['@playgama/bridge/LICENSE', 'Playgama-Bridge-LGPL-3.0.txt'],
            ['lucide-react/LICENSE', 'Lucide-React-ISC.txt'],
            ['react/LICENSE', 'React-MIT.txt'],
            ['react-dom/LICENSE', 'React-DOM-MIT.txt'],
            ['scheduler/LICENSE', 'Scheduler-MIT.txt'],
            ['tailwindcss/LICENSE', 'Tailwind-CSS-MIT.txt'],
            ['rolldown/LICENSE', 'Rolldown-MIT.txt'],
            ['three/LICENSE', 'Three.js-MIT.txt'],
          ];

          mkdirSync(licenseDir, {recursive: true});
          for (const [source, destination] of licenses) {
            const sourcePath = path.resolve(projectDir, 'node_modules', source);
            if (!existsSync(sourcePath)) {
              throw new Error(`Missing third-party license file: ${sourcePath}`);
            }
            copyFileSync(sourcePath, path.join(licenseDir, destination));
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': projectDir,
      },
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'three-vendor',
                test: /node_modules[\\/]three[\\/]/,
                maxSize: 400 * 1024,
                priority: 10,
              },
            ],
          },
        },
      },
    },
    server: {
      allowedHosts: ['.run.app'],
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
