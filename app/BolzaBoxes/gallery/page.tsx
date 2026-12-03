import BolzaBoxesNav from "@/components/BolzaBoxes/BolzaBoxesNav";
import BolzaBoxesCredits from "@/components/BolzaBoxes/BolzaBoxesCredits";
import GalleryGrid from "@/components/BolzaBoxes/GalleryGrid";
import { getGalleryPhotos } from "@/lib/BolzaBoxes/galleryServer";

// Simple mur de photos (liste dans lib/BolzaBoxes/gallery.ts) : pas de sélecteur de version, on défile librement
export default async function GalleryPage() {
    const photos = await getGalleryPhotos();
    return (
        <main className="min-h-screen bg-cream">
            <BolzaBoxesNav background={{ type: "fade", color: "#ece5d8" }} />
            <div className="px-1 pb-10 sm:px-2" style={{ paddingTop: "var(--bolzaboxes-nav-height)" }}>
                <GalleryGrid photos={photos} />
            </div>
            <BolzaBoxesCredits withSwitch={false} />
        </main>
    );
}
