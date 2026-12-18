"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { idLong, message, url } from "./client";

export type Envoi = {
    id: string;
    nom: string;
    avance: number;
    etat: "attente" | "cours" | "fini" | "erreur";
    erreur?: string;
};
export type AEnvoyer = { fichier: File; sous: string };
const MORCEAU = 16 * 1024 * 1024;
const dors = (ms: number) => new Promise((r) => setTimeout(r, ms));

function morceau(adresse: string, b: Blob, suivi: (n: number) => void) {
    return new Promise<{ statut: number; d: { erreur?: string; recu?: number } | null }>((ok, non) => {
        const x = new XMLHttpRequest();
        x.open("POST", adresse);
        x.setRequestHeader("Content-Type", "application/octet-stream");
        x.upload.onprogress = (e) => suivi(e.loaded);
        x.onload = () => {
            let d = null;
            try {
                d = JSON.parse(x.responseText);
            } catch {}
            ok({ statut: x.status, d });
        };
        x.onerror = () => non(new Error("Connexion perdue."));
        x.send(b);
    });
}
async function envoie(
    jeton: string | undefined,
    d: string,
    { fichier: f, sous }: AEnvoyer,
    suivi: (n: number) => void,
) {
    const id = idLong();
    let pos = 0,
        rates = 0;
    do {
        const fin = Math.min(pos + MORCEAU, f.size);
        let r;
        try {
            r = await morceau(
                url("envoi", jeton, { d, sous, nom: f.name, id, pos: String(pos), total: String(f.size) }),
                f.slice(pos, fin),
                (n) => suivi((pos + n) / (f.size || 1)),
            );
        } catch (e) {
            if (++rates > 6) throw e;
            await dors(1500 * rates);
            continue;
        }
        if (r.statut === 409 && typeof r.d?.recu === "number") {
            if (++rates > 8 || r.d.recu >= f.size) throw new Error("Reprise impossible.");
            pos = r.d.recu;
            continue;
        }
        if (r.statut >= 500 && r.statut !== 507 && ++rates <= 4) {
            await dors(1500 * rates);
            continue;
        }
        if (r.statut >= 300) throw new Error(r.d?.erreur ?? `Erreur ${r.statut}`);
        pos = fin;
        rates = 0;
        suivi(pos / (f.size || 1));
    } while (pos < f.size);
}

// Fichiers déposés, dossiers compris (l'arborescence est conservée)
export async function deposes(dt: DataTransfer): Promise<AEnvoyer[]> {
    const entrees = [...dt.items]
        .filter((i) => i.kind === "file")
        .map((i) => [i.webkitGetAsEntry?.(), i.getAsFile()] as const);
    const l: AEnvoyer[] = [];
    async function va(e: FileSystemEntry, sous: string) {
        if (e.name.startsWith(".")) return;
        if (e.isFile)
            l.push({ sous, fichier: await new Promise<File>((ok, non) => (e as FileSystemFileEntry).file(ok, non)) });
        else {
            const r = (e as FileSystemDirectoryEntry).createReader();
            for (;;) {
                const s = await new Promise<FileSystemEntry[]>((ok, non) => r.readEntries(ok, non));
                if (!s.length) break;
                for (const x of s) await va(x, sous ? `${sous}/${e.name}` : e.name);
            }
        }
    }
    for (const [e, f] of entrees) {
        if (e) await va(e, "");
        else if (f) l.push({ fichier: f, sous: "" });
    }
    return l;
}
export const choisis = (l: FileList): AEnvoyer[] =>
    [...l]
        .map((f) => ({ fichier: f, sous: f.webkitRelativePath.split("/").slice(0, -1).join("/") }))
        .filter((x) => !x.fichier.name.startsWith("."));

export function useEnvois(jeton: string | undefined, apres: () => void) {
    const [envois, setEnvois] = useState<Envoi[]>([]);
    const file = useRef<Promise<void>>(Promise.resolve());
    const suite = useRef(apres);
    useEffect(() => {
        suite.current = apres;
    });
    const actif = envois.some((e) => e.etat === "attente" || e.etat === "cours");
    useEffect(() => {
        if (!actif) return;
        const f = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener("beforeunload", f);
        return () => window.removeEventListener("beforeunload", f);
    }, [actif]);
    const ajoute = useCallback(
        (l: AEnvoyer[], d: string) => {
            const n = l.map((f) => ({ f, id: idLong() }));
            const change = (id: string, c: Partial<Envoi>) =>
                setEnvois((v) => v.map((x) => (x.id === id ? { ...x, ...c } : x)));
            setEnvois((v) => [
                ...v,
                ...n.map(({ f, id }) => ({ id, nom: f.fichier.name, avance: 0, etat: "attente" as const })),
            ]);
            file.current = file.current.then(async () => {
                let dernier = Date.now();
                for (const { f, id } of n) {
                    change(id, { etat: "cours" });
                    try {
                        await envoie(jeton, d, f, (a) => change(id, { avance: a }));
                        change(id, { etat: "fini", avance: 1 });
                    } catch (e) {
                        change(id, { etat: "erreur", erreur: message(e) });
                    }
                    if (Date.now() - dernier > 2500) {
                        dernier = Date.now();
                        suite.current();
                    }
                }
                suite.current();
            });
        },
        [jeton],
    );
    return {
        envois,
        ajoute,
        actif,
        vide: useCallback(() => setEnvois((v) => v.filter((x) => x.etat === "attente" || x.etat === "cours")), []),
    };
}
