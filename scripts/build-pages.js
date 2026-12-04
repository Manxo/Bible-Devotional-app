// Assemble only the static files needed by the GitHub Pages deployment.
const fs = require("node:fs");
const path = require("node:path");

// Locate the project and its generated Pages artifact folder.
const ROOT = path.resolve(__dirname, "..");
const OUTPUT = path.join(ROOT, "dist");

// Copy one required app file or folder into the Pages output directory.
function copyItem(relativePath) {
  const source = path.join(ROOT, relativePath);
  const target = path.join(OUTPUT, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(source, target, { recursive: true });
}

// Start with a clean output so removed app files cannot remain on the published site.
if (fs.existsSync(OUTPUT)) fs.rmSync(OUTPUT, { recursive: true, force: true });
fs.mkdirSync(OUTPUT, { recursive: true });

// Copy the public reader, admin editor, Supabase browser client, and installable app files.
["index.html", "admin.html", "styles.css", "admin.css", "app.js", "admin.js", "supabase-client.js", "supabase-config.js", "manifest.json", "service-worker.js", "icons"].forEach(copyItem);

// Publish only the full Bible translations needed by the in-app offline reader.
["bible.json", "asv.json", "bsb.json", "msb.json", "kjv.json", "net.json", "easy.json", "isv.json", "asvbt.json", "bbe.json", "mlv.json", "great.json", "mkjv.json", "logos.json", "kjvlite.json", "net2.json", "net2006.json"].forEach(file => copyItem(path.join("data", file)));

// Prevent GitHub Pages from applying Jekyll processing to the copied files.
fs.writeFileSync(path.join(OUTPUT, ".nojekyll"), "");
console.log(`GitHub Pages files prepared in ${path.relative(ROOT, OUTPUT)}.`);
