import type { Metadata } from "next";
import BolzaBoxesNav from "@/components/BolzaBoxes/BolzaBoxesNav";
import GalleryAlbumBar from "@/components/BolzaBoxes/GalleryAlbumBar";
import GalleryEditor, { GalleryEditorActions, GalleryLogin } from "@/components/BolzaBoxes/GalleryEditor";
import { GALLERY_ALBUMS } from "@/lib/BolzaBoxes/gallery";
import { getAlbumCounts, getEditorCandidates } from "@/lib/BolzaBoxes/galleryServer";
import { galleryAuthConfigured, isGalleryEditor } from "@/lib/BolzaBoxes/galleryAuth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Éditeur de la Galerie : on coche, album par album, les images à montrer aux visiteurs
export default async function GalleryEditPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    if (!(await isGalleryEditor())) return <GalleryLogin configured={galleryAuthConfigured()} />;

    const { album } = await searchParams;
    const active =
        typeof album === "string" && GALLERY_ALBUMS.some((a) => a.slug === album) ? album : GALLERY_ALBUMS[0].slug;
    const [candidates, counts] = await Promise.all([getEditorCandidates(active), getAlbumCounts()]);

    return (
        <main className="min-h-screen bg-cream pb-16">
            <BolzaBoxesNav background={{ type: "solid", color: "#ece5d8" }} />
            <div style={{ paddingTop: "var(--bolzaboxes-nav-height)" }}>
                <GalleryAlbumBar
                    albums={GALLERY_ALBUMS.map((a) => ({ ...a, count: counts[a.slug] }))}
                    active={active}
                    hrefBase="/BolzaBoxes/gallery/edit"
                    background="#ece5d8"
                    trailing={<GalleryEditorActions album={active} />}
                />
                <GalleryEditor key={active} candidates={candidates} />
            </div>
        </main>
    );
}
