import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { DISK_ROOT } from "@/lib/media/config";
import { PROJECT_ROOT, projectMediaUrl } from "./media";
import { GALLERY, GALLERY_FULL_WIDTH, GALLERY_THUMB_WIDTH, type GalleryPhoto } from "./gallery";

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const WORKSHOP = "Workshop";

// Dimensions déjà lues, par fichier et date de modification (seul l'en-tête de l'image est lu)
const sizeCache = new Map<string, { width: number; height: number }>();

async function imageSize(file: string, mtimeMs: number) {
    const key = `${file}:${mtimeMs}`;
    const cached = sizeCache.get(key);
    if (cached) return cached;
    const sharp = (await import("sharp")).default;
    const meta = await sharp(file).metadata();
    if (!meta.width || !meta.height) return null;
    // Orientation EXIF 5 à 8 : photo tournée d'un quart de tour, les versions servies sont redressées
    const turned = (meta.orientation ?? 1) >= 5;
    const size = turned ? { width: meta.height, height: meta.width } : { width: meta.width, height: meta.height };
    sizeCache.set(key, size);
    return size;
}

// Les noms de fichiers venus du Mac peuvent être en Unicode décomposé : on compare en NFC
const nfc = (s: string) => s.normalize("NFC");
const stripExt = (s: string) => s.replace(/\.[^.]+$/, "");

async function filesOf(dirRel: string): Promise<string[]> {
    try {
        const entries = await readdir(path.join(DISK_ROOT, PROJECT_ROOT, WORKSHOP, dirRel), { withFileTypes: true });
        return entries.filter((e) => e.isFile() && !e.name.startsWith(".")).map((e) => e.name);
    } catch {
        return [];
    }
}

export async function getGalleryPhotos(): Promise<GalleryPhoto[]> {
    const relatives: string[] = [];
    for (const source of GALLERY) {
        const names = await filesOf(source.dir);
        if ("files" in source) {
            for (const wanted of source.files) {
                const w = nfc(wanted);
                const found =
                    names.find((n) => nfc(n) === w && IMAGE_EXT.test(n)) ??
                    names.find((n) => nfc(stripExt(n)) === w && IMAGE_EXT.test(n));
                if (found) relatives.push(`${source.dir}/${found}`);
            }
        } else {
            const exts = new Set(source.ext.map((e) => e.toLowerCase()));
            names
                .filter((n) => exts.has(n.slice(n.lastIndexOf(".") + 1).toLowerCase()))
                .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }))
                .forEach((n) => relatives.push(`${source.dir}/${n}`));
        }
    }

    const photos = await Promise.all(
        relatives.map(async (rel): Promise<GalleryPhoto | null> => {
            const file = path.join(DISK_ROOT, PROJECT_ROOT, WORKSHOP, rel);
            try {
                const size = await imageSize(file, (await stat(file)).mtimeMs);
                if (!size) return null;
                const projectRel = `${WORKSHOP}/${rel}`;
                return {
                    thumb: projectMediaUrl(projectRel, GALLERY_THUMB_WIDTH),
                    full: projectMediaUrl(projectRel, GALLERY_FULL_WIDTH),
                    ...size,
                };
            } catch {
                return null;
            }
        }),
    );
    return photos.filter((p): p is GalleryPhoto => p !== null);
}
