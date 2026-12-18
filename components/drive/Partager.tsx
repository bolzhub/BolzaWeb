"use client";
import { useEffect, useState } from "react";
import type { Partage } from "@/lib/drive/types";
import { dateCourte, fais, lis, message } from "./client";
import { Bouton, BoutonIcone, Fenetre, champ } from "./ui";

export default function Partager({
    chemin,
    nom,
    dossier,
    ferme,
}: {
    chemin: string;
    nom: string;
    dossier: boolean;
    ferme: (change: boolean) => void;
}) {
    const [l, setL] = useState<Partage[] | null>(null);
    const [role, setRole] = useState<Partage["role"]>("lecture");
    const [jours, setJours] = useState(0);
    const [err, setErr] = useState("");
    const [copie, setCopie] = useState("");
    const [change, setChange] = useState(false);
    useEffect(() => {
        lis<Partage[]>("partages", undefined, { f: chemin }).then(setL, (e) => setErr(message(e)));
    }, [chemin]);
    const lien = (p: Partage) => `${location.origin}/drive/p/${p.jeton}`;
    const copier = async (p: Partage) => {
        try {
            await navigator.clipboard.writeText(lien(p));
            setCopie(p.jeton);
        } catch {
            setErr("Copie impossible : sélectionnez le lien à la main.");
        }
    };
    return (
        <Fenetre titre={`Partager « ${nom} »`} ferme={() => ferme(change)} large>
            <p className="mb-4 text-sm text-[#444746]">
                La personne qui a le lien ouvre {dossier ? "ce dossier et tout ce qu’il contient" : "ce fichier"}, sans
                mot de passe. Le reste du drive lui reste invisible.
            </p>
            <div className="flex flex-wrap gap-2 p-0.5">
                <select
                    aria-label="Droits"
                    value={role}
                    onChange={(e) => setRole(e.target.value as Partage["role"])}
                    className={`${champ} !w-auto grow cursor-pointer`}
                >
                    <option value="lecture">Peut voir et télécharger</option>
                    <option value="edition">Peut aussi modifier</option>
                </select>
                <select
                    aria-label="Durée"
                    value={jours}
                    onChange={(e) => setJours(Number(e.target.value))}
                    className={`${champ} !w-auto cursor-pointer`}
                >
                    <option value={0}>Sans limite de durée</option>
                    <option value={1}>1 jour</option>
                    <option value={7}>7 jours</option>
                    <option value={30}>30 jours</option>
                </select>
                <Bouton
                    icone="lien"
                    plein
                    onClick={async () => {
                        try {
                            const p = await fais<Partage>("partager", undefined, { chemin, role, jours });
                            setL((x) => [...(x ?? []), p]);
                            setChange(true);
                            await copier(p);
                        } catch (e) {
                            setErr(message(e));
                        }
                    }}
                    className="!h-10"
                >
                    Créer un lien
                </Bouton>
            </div>
            {err && <p className="mt-3 text-sm text-[#b3261e]">{err}</p>}
            <div className="mt-5 space-y-2">
                {l?.map((p) => (
                    <div key={p.jeton} className="rounded-xl bg-[#f0f4f9] p-3">
                        <div className="flex items-center justify-between gap-2 text-sm">
                            <span>
                                {p.role === "edition" ? "Peut modifier" : "Peut voir"}
                                {p.expire ? `, jusqu’au ${dateCourte(p.expire)}` : ""}
                            </span>
                            <span className="flex">
                                <Bouton onClick={() => void copier(p)}>{copie === p.jeton ? "Copié" : "Copier"}</Bouton>
                                <BoutonIcone
                                    icone="corbeille"
                                    t={18}
                                    titre="Supprimer ce lien"
                                    onClick={() =>
                                        fais("departager", undefined, { jeton: p.jeton }).then(
                                            () => {
                                                setL((x) => x?.filter((y) => y !== p) ?? null);
                                                setChange(true);
                                            },
                                            (e) => setErr(message(e)),
                                        )
                                    }
                                />
                            </span>
                        </div>
                        <input
                            readOnly
                            aria-label="Lien"
                            value={lien(p)}
                            onFocus={(e) => e.target.select()}
                            className="w-full bg-transparent text-xs text-[#444746] outline-none"
                        />
                    </div>
                ))}
            </div>
        </Fenetre>
    );
}
