// Runs after `vite build`: generates the offline-first service worker
// (src/sw.js) into the published public output, precaching every built app
// asset. Kept as a standalone script because hooking the bundler's own
// lifecycle events is unreliable across Vite versions.
import { injectManifest } from "workbox-build";

// The publish output is dist/client (configured via nitro.output in
// vite.config.ts); fall back to the nitro default when building outside
// the sandbox.
import { existsSync } from "node:fs";

const publicDir = existsSync("dist/client") ? "dist/client" : ".output/public";
const result = await injectManifest({
  swSrc: "src/sw.js",
  swDest: `${publicDir}/sw.js`,
  globDirectory: publicDir,
  globPatterns: ["**/*.{js,css,html,ico,png,svg,webmanifest,woff2}"],
  globIgnores: ["sw.js", "شعار_سندس_حسين-03.png"],
  maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
});

if (result.warnings.length > 0) {
  for (const warning of result.warnings) console.warn(warning);
}
console.log(`Service worker generated with ${result.count} precached assets.`);
