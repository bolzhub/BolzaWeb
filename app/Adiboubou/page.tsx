import type { Metadata } from "next";
import AdiboubouGame from "@/components/Adiboubou/AdiboubouGame";
import { getLang } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
    return (await getLang()) === "fr"
        ? { title: "Adiboubou", description: "Un jeu de réflexion où l'on pousse les mots pour changer les règles." }
        : { title: "Adiboubou", description: "A puzzle game where you push words around to change the rules." };
}

export default function AdiboubouPage() {
    return <AdiboubouGame />;
}
