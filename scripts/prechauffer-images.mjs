// Prépare à l'avance les versions réduites (WebP) et les conversions STL → GLB servies par /api/media,
// pour qu'aucun visiteur n'attende leur calcul sur la Pi (jusqu'à ~1,5 s par photo).
// Les fichiers déjà en cache répondent en quelques millisecondes : le relancer ne coûte presque rien.
// Une requête à la fois, pour ne pas ralentir le site pendant ce temps.
//
// Usage (sur la Pi, site lancé) : node scripts/prechauffer-images.mjs [http://localhost:3000]

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const SITE = process.argv[2] ?? "http://localhost:3000";
const DISK_ROOT = process.env.DISK_ROOT ?? "/mnt/Bolzananas";
const PROJECT = "Crafts/Workshop/Root_BolzaBoxes";

// Dossiers des pages BolzaBoxes et largeur demandée par le site (voir lib/BolzaBoxes/types.ts, IMAGE_WIDTH)
const IMAGE_DIRS = [
    ["Workshop/13-Website/Factions", 1600],
    ["Workshop/8-Photoshoot/Factions/French", 1600],
];
const MODEL_DIR = "Models";
const IMAGE_EXT = /\.(jpe?g|png)$/i;

const glbSource = await readFile(new URL("../lib/media/glbVersion.ts", import.meta.url), "utf8");
const GLB_VERSION = glbSource.match(/GLB_VERSION\s*=\s*"([^"]+)"/)?.[1];

async function* walk(dir) {
    let entries;
    try {
        entries = await readdir(dir, { withFileTypes: true });
    } catch {
        return;
    }
    for (const e of entries) {
        if (e.name.startsWith(".")) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) yield* walk(full);
        else if (e.isFile()) yield full;
    }
}

function url(relative, query) {
    const encoded = relative.split("/").map(encodeURIComponent).join("/");
    return `${SITE}/api/media/${encoded}?${query}`;
}

const urls = [];
for (const [dir, width] of IMAGE_DIRS) {
    for await (const f of walk(path.join(DISK_ROOT, PROJECT, dir))) {
        if (IMAGE_EXT.test(f)) urls.push(url(path.relative(DISK_ROOT, f), `w=${width}`));
    }
}
if (GLB_VERSION) {
    for await (const f of walk(path.join(DISK_ROOT, PROJECT, MODEL_DIR))) {
        if (/\.stl$/i.test(f) && f.includes("Snap_fit")) urls.push(url(path.relative(DISK_ROOT, f), `as=glb&v=${GLB_VERSION}`));
    }
}

// Juste après un redémarrage (npm run redeploy), le site met quelques secondes à répondre
for (let i = 0; i < 60; i++) {
    try {
        if ((await fetch(SITE)).ok) break;
    } catch {
        // pas encore prêt
    }
    await new Promise((r) => setTimeout(r, 2000));
}

// Pages dont les images sont listées dans le code : on reprend les adresses /api/media de la page elle-même
// (vignettes et grandes versions de la Galerie, images d'accueil…)
const PAGES = ["/BolzaBoxes", "/BolzaBoxes/gallery", "/BolzaBoxes/configurations", "/BolzaBoxes/making-of"];
for (const page of PAGES) {
    try {
        const html = (await (await fetch(SITE + page)).text()).replace(/\\u0026|&amp;/g, "&");
        for (const m of new Set(html.match(/\/api\/media\/[^"'\\\s)]+\?(?:w=\d+|as=glb[^"'\\\s)]*)/g) ?? [])) {
            urls.push(SITE + m);
        }
    } catch (err) {
        console.error(`page ${page} : ${err.message}`);
    }
}

let calcules = 0;
let erreurs = 0;
const debut = Date.now();
for (const u of urls) {
    const t = Date.now();
    try {
        const res = await fetch(u);
        await res.arrayBuffer();
        if (!res.ok) {
            erreurs++;
            console.error(`${res.status} ${decodeURIComponent(u)}`);
        } else if (Date.now() - t > 150) calcules++;
    } catch (err) {
        erreurs++;
        console.error(`échec ${decodeURIComponent(u)} : ${err.message}`);
    }
}
console.log(
    `${urls.length} fichiers vérifiés, ~${calcules} calculés, ${erreurs} erreurs, en ${Math.round((Date.now() - debut) / 1000)} s`,
);
