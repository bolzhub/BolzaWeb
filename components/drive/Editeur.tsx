"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { estCollab, genreDe, nomAffiche } from "@/lib/drive/genres";
import type { Role } from "@/lib/drive/types";
import { DERNIER, fais, lienEditeur, telecharge } from "./client";
import { Icone, IconeGenre } from "./icones";
import Partager from "./Partager";
import { Bouton, BoutonIcone, Demande, useMenu, type LigneMenu } from "./ui";
import { useSalle } from "./useSalle";
import { Attente } from "./Vues";

const Doc = dynamic(() => import("./EditeurDoc"), { ssr: false, loading: () => <Attente /> }),
    Tableur = dynamic(() => import("./EditeurTableur"), { ssr: false, loading: () => <Attente /> }),
    Diapos = dynamic(() => import("./EditeurDiapos"), { ssr: false, loading: () => <Attente /> }),
    Texte = dynamic(() => import("./EditeurTexte"), { ssr: false, loading: () => <Attente /> });
const ETATS = {
    ouverture: "Ouverture…",
    enregistre: "Enregistré",
    envoi: "Enregistrement…",
    coupe: "Hors ligne : vos modifications partiront au retour du réseau",
};

export default function Editeur({
    chemin,
    jeton,
    role,
    seul,
}: {
    chemin: string;
    jeton?: string;
    role: Role;
    seul?: boolean;
}) {
    const ecriture = role !== "lecture";
    const { salle, etat, erreur, souci, chemin: ou, gens } = useSalle(chemin, jeton, ecriture);
    const fichier = ou.slice(ou.lastIndexOf("/") + 1),
        nom = nomAffiche(fichier),
        genre = genreDe(fichier),
        dossier = ou.slice(0, Math.max(0, ou.lastIndexOf("/")));
    const exports = useRef<() => LigneMenu[]>(() => []);
    const exporte = useCallback((f: () => LigneMenu[]) => void (exports.current = f), []);
    const [alerte, setAlerte] = useState("");
    const [f, setF] = useState<"" | "nom" | "partage" | "moi">("");
    const { ouvre, menu } = useMenu();
    const moi = gens.find((g) => g.moi);
    useEffect(() => {
        document.title = nom;
        if (ou !== chemin) history.replaceState(null, "", lienEditeur(jeton, ou));
    }, [nom, ou, chemin, jeton]);
    useEffect(() => {
        if (jeton) return;
        if (!erreur) localStorage.setItem(DERNIER, ou);
        else if (localStorage.getItem(DERNIER) === ou) localStorage.removeItem(DERNIER);
    }, [ou, jeton, erreur]);
    const retour = jeton
        ? `/drive/p/${jeton}${dossier ? `?d=${encodeURIComponent(dossier)}` : ""}`
        : `/drive${dossier ? `?d=${encodeURIComponent(dossier)}` : ""}`;
    const Corps =
        genre === "document" ? Doc : genre === "tableur" ? Tableur : genre === "presentation" ? Diapos : Texte;
    return (
        <div className="drive-editeur flex h-dvh flex-col overflow-hidden bg-white">
            <header
                data-nav-row="drive-editeur"
                className="drive-ecran flex h-14 shrink-0 items-center gap-2 px-2 sm:px-3"
            >
                {!seul && (
                    <a
                        href={retour}
                        title="Retour au dossier"
                        aria-label="Retour au dossier"
                        className="flex size-9 shrink-0 items-center justify-center rounded-full text-[#444746] hover:bg-black/8"
                    >
                        <Icone n="retour" />
                    </a>
                )}
                <IconeGenre g={genre} t={28} />
                <button
                    type="button"
                    disabled={!ecriture || seul}
                    onClick={() => setF("nom")}
                    title={ecriture && !seul ? "Renommer" : undefined}
                    className="trim-cap min-w-0 truncate rounded py-1.5 text-lg enabled:cursor-text enabled:hover:underline"
                >
                    {nom}
                </button>
                <span className="trim-cap min-w-0 shrink truncate py-1.5 text-xs text-[#5f6368] max-sm:hidden">
                    {!ecriture ? "Lecture seule" : souci || ETATS[etat]}
                </span>
                <div className="ml-auto flex shrink-0 items-center gap-1">
                    <div className="flex items-center -space-x-1.5 pr-1">
                        {gens.slice(0, 6).map((g) => (
                            <button
                                key={g.id}
                                type="button"
                                title={g.moi ? `${g.nom} (vous) : changer de nom` : g.nom}
                                onClick={() => g.moi && setF("moi")}
                                style={{ background: g.couleur }}
                                className={`flex size-8 items-center justify-center rounded-full border-2 border-white text-sm font-semibold text-white ${g.moi ? "cursor-pointer" : "cursor-default"}`}
                            >
                                {[...g.nom][0]?.toUpperCase()}
                            </button>
                        ))}
                    </div>
                    {genre === "presentation" && (
                        <BoutonIcone
                            icone="lecture"
                            titre="Projeter"
                            onClick={() => {
                                const l = exports.current().find((x) => x && x !== "trait" && x.texte === "Projeter");
                                if (l && l !== "trait") l.action();
                            }}
                        />
                    )}
                    <BoutonIcone
                        icone="telecharge"
                        titre="Télécharger, imprimer"
                        onClick={(e) =>
                            ouvre(e, [
                                ...exports.current(),
                                estCollab(genre) &&
                                    role === "admin" && {
                                        icone: "drive",
                                        texte: "Fichier du drive",
                                        action: () => telecharge(jeton, [{ chemin: ou, dossier: false }]),
                                    },
                            ])
                        }
                    />
                    {role === "admin" && (
                        <Bouton icone="partage" plein onClick={() => setF("partage")} className="max-sm:!px-2.5">
                            <span className="max-sm:hidden">Partager</span>
                        </Bouton>
                    )}
                </div>
            </header>
            {(alerte || (etat === "coupe" && !erreur)) && (
                <div className="drive-ecran flex shrink-0 items-center justify-between gap-2 bg-[#fce8b2] px-4 py-1.5 text-sm">
                    {alerte || ETATS.coupe}
                    {alerte && (
                        <button type="button" className="cursor-pointer" onClick={() => setAlerte("")}>
                            Fermer
                        </button>
                    )}
                </div>
            )}
            {erreur ? (
                <div className="flex grow flex-col items-center justify-center gap-4 p-8 text-center">
                    <p>{erreur}</p>
                    <div className="flex gap-2">
                        <Bouton onClick={() => location.reload()}>Recharger</Bouton>
                        {!seul && (
                            <Bouton plein onClick={() => location.assign(retour)}>
                                Retour au dossier
                            </Bouton>
                        )}
                    </div>
                </div>
            ) : salle ? (
                <Corps
                    key={genre}
                    {...{ salle, ecriture, nom: estCollab(genre) ? nom : fichier, jeton, exporte, erreur: setAlerte }}
                />
            ) : (
                <Attente t="Ouverture…" />
            )}
            {f === "nom" && (
                <Demande
                    titre="Renommer"
                    valeur={nom}
                    ok="Renommer"
                    ferme={() => setF("")}
                    valider={(n) =>
                        fais("renommer", jeton, {
                            chemin: ou,
                            nom: n + (estCollab(genre) ? fichier.slice(nom.length) : ""),
                        })
                    }
                />
            )}
            {f === "moi" && (
                <Demande
                    titre="Votre nom pour les autres"
                    valeur={moi?.nom}
                    ok="Valider"
                    ferme={() => setF("")}
                    valider={async (n) => {
                        localStorage.setItem("drive-nom", n.slice(0, 40));
                        salle?.presence.setLocalStateField("user", {
                            ...salle.presence.getLocalState()?.user,
                            name: n.slice(0, 40),
                        });
                    }}
                />
            )}
            {f === "partage" && <Partager chemin={ou} nom={nom} dossier={false} ferme={() => setF("")} />}
            {menu}
        </div>
    );
}
