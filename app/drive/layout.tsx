import type { Metadata, Viewport } from "next";
import "./drive.css";

export const metadata: Metadata = {
    title: { absolute: "Drive" },
    robots: { index: false, follow: false },
    referrer: "no-referrer", // un lien de partage ne doit pas fuiter vers les sites ouverts depuis un document
    openGraph: { title: "Drive", siteName: "Drive", description: "", images: [] },
};
export const viewport: Viewport = { themeColor: "#ffffff", colorScheme: "light" };

export default function DriveLayout({ children }: { children: React.ReactNode }) {
    return <div className="drive-clair min-h-dvh bg-white text-[#1f1f1f]">{children}</div>;
}
