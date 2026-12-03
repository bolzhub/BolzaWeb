import { mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { DISK_ROOT } from "@/lib/media/config";
import { looseKey, resolveLoose } from "@/lib/media/loosePath";
import { PROJECT_ROOT, projectMediaUrl } from "./media";
import {
    GALLERY_ALBUMS,
    GALLERY_EDITOR_WIDTH,
    GALLERY_FULL_WIDTH,
    GALLERY_SELECTION_FILE,
    GALLERY_THUMB_WIDTH,
    type GalleryAlbum,
    type GalleryCandidate,
    type GalleryPhoto,
} from "./gallery";

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const WORKSHOP_DIR = path.join(DISK_ROOT, PROJECT_ROOT, "Workshop");

// ── Fichiers des albums ─────────────────────────────────────────────────────

type DiskImage = {
    rel: string; // chemin réel, relatif à Workshop/
    key: string; // même chemin sans numéros de dossiers (clé enregistrée)
    abs: string;
};

async function walkImages(dir: string, out: string[]) {
    let entries;
    try {
        entries = await readdir(dir, { withFileTypes: true });
    } catch {
        return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }));
    for (const e of entries) {
        if (e.name.startsWith(".") || e.name.includes(".sync-conflict-")) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) await walkImages(full, out);
        else if (e.isFile() && IMAGE_EXT.test(e.name)) out.push(full);
    }
}

// Liste gardée quelques secondes : chaque visite compte les photos de tous les albums
const albumCache = new Map<string, { at: number; images: Promise<DiskImage[]> }>();
const ALBUM_TTL_MS = 10_000;

function albumImages(album: GalleryAlbum): Promise<DiskImage[]> {
    const hit = albumCache.get(album.slug);
    if (hit && Date.now() - hit.at < ALBUM_TTL_MS) return hit.images;
    const images = listAlbumImages(album);
    albumCache.set(album.slug, { at: Date.now(), images });
    return images;
}

async function listAlbumImages(album: GalleryAlbum): Promise<DiskImage[]> {
    const images: DiskImage[] = [];
    for (const dir of album.dirs) {
        const real = await resolveLoose(WORKSHOP_DIR, dir);
        if (!real) continue;
        const files: string[] = [];
        await walkImages(real, files);
        for (const abs of files) {
            const rel = path.relative(WORKSHOP_DIR, abs).split(path.sep).join("/");
            images.push({ rel, key: looseKey(rel), abs });
        }
    }
    return images;
}

// ── Choix de l'éditeur ──────────────────────────────────────────────────────

type SelectionFile = { version: 1; selected: string[] };

async function selectionPath(): Promise<string> {
    // Le dossier Website peut être renuméroté : on écrit à côté du dossier réel
    const dir = path.dirname(GALLERY_SELECTION_FILE);
    const realDir = (await resolveLoose(WORKSHOP_DIR, dir)) ?? path.join(WORKSHOP_DIR, dir);
    return path.join(realDir, path.basename(GALLERY_SELECTION_FILE));
}

export async function readSelection(): Promise<Set<string>> {
    try {
        const data = JSON.parse(await readFile(await selectionPath(), "utf8")) as SelectionFile;
        return new Set(Array.isArray(data.selected) ? data.selected : []);
    } catch {
        return new Set();
    }
}

// Écritures l'une après l'autre (deux cases cochées très vite ne doivent pas s'écraser)
let writeQueue: Promise<unknown> = Promise.resolve();

export function updateSelection(changes: { key: string; selected: boolean }[]): Promise<number> {
    const run = async () => {
        const selection = await readSelection();
        for (const { key, selected } of changes) {
            if (selected) selection.add(key);
            else selection.delete(key);
        }
        const file = await selectionPath();
        await mkdir(path.dirname(file), { recursive: true });
        const data: SelectionFile = { version: 1, selected: [...selection].sort() };
        const tmp = `${file}.${process.pid}.tmp`;
        await writeFile(tmp, JSON.stringify(data, null, 2) + "\n");
        await rename(tmp, file);
        return selection.size;
    };
    const next = writeQueue.then(run, run);
    writeQueue = next.catch(() => undefined);
    return next;
}

// Toutes les images connues des albums : sert à refuser une clé inventée
export async function allCandidateKeys(): Promise<Set<string>> {
    const keys = new Set<string>();
    for (const album of GALLERY_ALBUMS) for (const img of await albumImages(album)) keys.add(img.key);
    return keys;
}

// ── Pages ───────────────────────────────────────────────────────────────────

// Dimensions déjà lues, par fichier et date de modification (seul l'en-tête de l'image est lu)
const sizeCache = new Map<string, { width: number; height: number } | null>();

async function imageSize(file: string) {
    let mtime;
    try {
        mtime = (await stat(file)).mtimeMs;
    } catch {
        return null;
    }
    const cacheKey = `${file}:${mtime}`;
    if (sizeCache.has(cacheKey)) return sizeCache.get(cacheKey)!;
    let size = null;
    try {
        const sharp = (await import("sharp")).default;
        const meta = await sharp(file).metadata();
        if (meta.width && meta.height) {
            // Orientation EXIF 5 à 8 : photo tournée d'un quart de tour, les versions servies sont redressées
            const turned = (meta.orientation ?? 1) >= 5;
            size = turned ? { width: meta.height, height: meta.width } : { width: meta.width, height: meta.height };
        }
    } catch {
        // image illisible : ignorée
    }
    sizeCache.set(cacheKey, size);
    return size;
}

const mediaUrl = (rel: string, width: number) => projectMediaUrl(`Workshop/${rel}`, width);

async function toPhotos(images: DiskImage[]): Promise<GalleryPhoto[]> {
    const photos = await Promise.all(
        images.map(async (img): Promise<GalleryPhoto | null> => {
            const size = await imageSize(img.abs);
            if (!size) return null;
            return {
                thumb: mediaUrl(img.rel, GALLERY_THUMB_WIDTH),
                full: mediaUrl(img.rel, GALLERY_FULL_WIDTH),
                ...size,
            };
        }),
    );
    return photos.filter((p): p is GalleryPhoto => p !== null);
}

function shuffle<T>(items: T[]): T[] {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// Photos cochées d'un album, ou de tous (« all », mélangées à chaque visite)
export async function getGalleryPhotos(slug: string): Promise<GalleryPhoto[]> {
    const selection = await readSelection();
    const albums =
        slug === "all"
            ? GALLERY_ALBUMS.filter((a) => a.inAll !== false)
            : GALLERY_ALBUMS.filter((a) => a.slug === slug);
    const seen = new Set<string>();
    const images: DiskImage[] = [];
    for (const album of albums) {
        for (const img of await albumImages(album)) {
            if (selection.has(img.key) && !seen.has(img.key)) {
                seen.add(img.key);
                images.push(img);
            }
        }
    }
    return toPhotos(slug === "all" ? shuffle(images) : images);
}

// Nombre d'images cochées par album (pour masquer les onglets vides côté visiteurs)
export async function getAlbumCounts(): Promise<Record<string, number>> {
    const selection = await readSelection();
    const counts: Record<string, number> = {};
    for (const album of GALLERY_ALBUMS) {
        counts[album.slug] = (await albumImages(album)).filter((img) => selection.has(img.key)).length;
    }
    return counts;
}

// Toutes les images d'un album, cochées ou non, pour l'éditeur
export async function getEditorCandidates(slug: string): Promise<GalleryCandidate[]> {
    const album = GALLERY_ALBUMS.find((a) => a.slug === slug);
    if (!album) return [];
    const selection = await readSelection();
    // Dimensions réelles (en-têtes seulement, gardées en mémoire) : l'éditeur montre chaque image entière
    const images = await albumImages(album);
    const sizes = await Promise.all(images.map((img) => imageSize(img.abs)));
    return images.map((img, i) => {
        const slash = img.rel.lastIndexOf("/");
        return {
            key: img.key,
            name: img.rel.slice(slash + 1),
            folder: img.rel.slice(0, slash),
            thumb: mediaUrl(img.rel, GALLERY_EDITOR_WIDTH),
            full: mediaUrl(img.rel, GALLERY_FULL_WIDTH),
            selected: selection.has(img.key),
            width: sizes[i]?.width ?? 1,
            height: sizes[i]?.height ?? 1,
        };
    });
}
