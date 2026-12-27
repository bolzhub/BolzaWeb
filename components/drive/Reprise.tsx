"use client";
import { useEffect } from "react";
import { DERNIER, lienEditeur } from "./client";
import { Attente } from "./Vues";

// Éditeur ouvert sans nom de fichier : on reprend le dernier document de cet appareil, sinon on va au drive
export default function Reprise() {
    useEffect(() => {
        const f = localStorage.getItem(DERNIER);
        location.replace(f ? lienEditeur(undefined, f) : "/drive");
    }, []);
    return <Attente t="Ouverture…" />;
}
