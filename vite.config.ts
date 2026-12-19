import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      {
        name: 'cjs-figure-check-esm',
        transform(code: string, id: string) {
          const normalized = id.replace(/\\/g, '/').split('?')[0];
          if (
            normalized.endsWith('/src/lib/figureCheck.js') &&
            code.includes('module.exports') &&
            !/\bexport\s+/.test(code)
          ) {
            return {
              code: `const module = { exports: {} };\nconst exports = module.exports;\n${code}\nexport { TEMPLATES, REF_RE, extractNumbers, numbersWithUnit, paramValue, checkFigure, applyPolicy };\nexport default module.exports;\n`,
              map: null,
            };
          }
          if (
            normalized.endsWith('/src/lib/figureLibrary.js') &&
            code.includes('module.exports') &&
            !/\bexport\s+/.test(code)
          ) {
            return {
              code: `const module = { exports: {} };\nconst exports = module.exports;\n${code}\nexport const { render, PRELUDE, ids, get, forLesson, toCheckTemplates, list, REG } = module.exports;\nexport default module.exports;\n`,
              map: null,
            };
          }
          if (
            normalized.endsWith('/src/lib/robustGemini.js') &&
            code.includes('module.exports') &&
            !/\bexport\s+/.test(code)
          ) {
            return {
              code: `const module = { exports: {} };\nconst exports = module.exports;\n${code}\nexport const { estimateTokens, splitText, classifyError, callWithRetry, runChunks, mergeTopics } = module.exports;\nexport default module.exports;\n`,
              map: null,
            };
          }
          if (
            normalized.endsWith('/src/lib/examTemplate.js') &&
            code.includes('module.exports') &&
            !/\bexport\s+/.test(code)
          ) {
            return {
              code: `const module = { exports: {} };\nconst exports = module.exports;\n${code}\nexport const { THEMES, buildPreamble, buildDocument, esc, autoCols, plainLen } = module.exports;\nexport default module.exports;\n`,
              map: null,
            };
          }
          if (
            normalized.endsWith('/src/lib/sampleExam.js') &&
            code.includes('module.exports') &&
            !/\bexport\s+/.test(code)
          ) {
            return {
              code: `const module = { exports: {} };\nconst exports = module.exports;\n${code}\nexport default module.exports;\n`,
              map: null,
            };
          }
          return null;
        },
      },
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
