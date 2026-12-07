#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const candidates = [
  "node_modules/expo/node_modules/@expo/cli/build/src/start/server/middleware/ExpoGoManifestHandlerMiddleware.js",
  "node_modules/@expo/cli/build/src/start/server/middleware/ExpoGoManifestHandlerMiddleware.js",
];

const targetPattern =
  /launchAsset:\s*\{\s*key:\s*['"]bundle['"],\s*contentType:\s*['"]application\/javascript['"],\s*url:\s*bundleUrl\s*\}/;

const replacement = `launchAsset: {
                key: process.env.WASWOWANN_BUILD_ID ? \`bundle-\${process.env.WASWOWANN_BUILD_ID}\` : 'bundle',
                contentType: 'application/javascript',
                url: process.env.WASWOWANN_BUILD_ID ? \`\${bundleUrl}\${bundleUrl.includes('?') ? '&' : '?'}waswowannBuild=\${encodeURIComponent(process.env.WASWOWANN_BUILD_ID)}\` : bundleUrl
            }`;

let foundAny = false;
for (const relPath of candidates) {
  const fullPath = path.resolve(process.cwd(), relPath);
  if (!fs.existsSync(fullPath)) continue;
  foundAny = true;
  const content = fs.readFileSync(fullPath, "utf8");
  if (content.includes("WASWOWANN_BUILD_ID")) {
    console.log(`Already patched: ${relPath}`);
    continue;
  }
  if (!targetPattern.test(content)) {
    console.error(`ERROR: Expected launchAsset block not found in ${relPath}`);
    process.exit(1);
  }
  const updated = content.replace(targetPattern, replacement);
  fs.writeFileSync(fullPath, updated, "utf8");
  console.log(`Patched launchAsset key/url in: ${relPath}`);
}

if (!foundAny) {
  console.error("ERROR: ExpoGoManifestHandlerMiddleware.js not found in node_modules.");
  process.exit(1);
}
