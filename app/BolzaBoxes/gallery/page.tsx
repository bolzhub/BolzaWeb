import Link from "next/link";
import BolzaBoxesNav from "@/components/BolzaBoxes/BolzaBoxesNav";
import BolzaBoxesCredits from "@/components/BolzaBoxes/BolzaBoxesCredits";
import GalleryAlbumBar from "@/components/BolzaBoxes/GalleryAlbumBar";
import GalleryGrid from "@/components/BolzaBoxes/GalleryGrid";
import { ALL_ALBUM, GALLERY_ALBUMS } from "@/lib/BolzaBoxes/gallery";
import { getAlbumCounts, getGalleryPhotos } from "@/lib/BolzaBoxes/galleryServer";
import { isGalleryEditor } from "@/lib/BolzaBoxes/galleryAuth";
import { getLang } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

// Mur de photos par album (albums et dossiers : lib/BolzaBoxes/gallery.ts ; choix des photos : /BolzaBoxes/gallery/edit).
// Pas de sélecteur de version, on défile librement. Fond sombre, comme les galeries LifeDrawing.
const BACKGROUND = "#1a1a1a";
export default async function GalleryPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    const { album } = await searchParams;
    const counts = await getAlbumCounts();
    // Les albums sans photo cochée n'apparaissent pas aux visiteurs
    const visible = GALLERY_ALBUMS.filter((a) => counts[a.slug] > 0);
    const active = typeof album === "string" && visible.some((a) => a.slug === album) ? album : ALL_ALBUM.slug;

    const [photos, editor, lang] = await Promise.all([getGalleryPhotos(active), isGalleryEditor(), getLang()]);

    return (
        <main className="min-h-screen" style={{ backgroundColor: BACKGROUND }}>
            <BolzaBoxesNav background={{ type: "solid", color: BACKGROUND }} />
            <div style={{ paddingTop: "var(--bolzaboxes-nav-height)" }}>
                <GalleryAlbumBar
                    albums={[ALL_ALBUM, ...visible]}
                    active={active}
                    hrefBase="/BolzaBoxes/gallery"
                    background={BACKGROUND}
                    theme="dark"
                    trailing={
                        editor && (
                            <Link
                                href={`/BolzaBoxes/gallery/edit?album=${active === "all" ? GALLERY_ALBUMS[0].slug : active}`}
                                className="shrink-0 whitespace-nowrap rounded-full border border-cream/30 px-4 py-1.5 text-sm text-cream hover:bg-cream/10"
                            >
                                {lang === "fr" ? "✎ Modifier" : "✎ Edit"}
                            </Link>
                        )
                    }
                />
                <div className="px-1 pb-10 pt-1 sm:px-2">
                    <GalleryGrid key={active} photos={photos} />
                </div>
            </div>
            <BolzaBoxesCredits withSwitch={false} />
        </main>
    );
}
