"use client";
import { useEffect, useState } from "react";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import * as Y from "yjs";
import { idLong, u8, url } from "./client";

export type EtatLien = "ouverture" | "enregistre" | "envoi" | "coupe";
export type Salle = { doc: Y.Doc; presence: Awareness };
export type Personne = { id: number; nom: string; couleur: string; moi: boolean };

const COULEURS = ["#c2410c", "#0f766e", "#6d28d9", "#be123c", "#1d4ed8", "#4d7c0f", "#a16207", "#a21caf", "#0e7490"];
const ANIMAUX = ["Lapin", "Renard", "Loutre", "Hérisson", "Blaireau", "Corbeau", "Lynx", "Castor", "Hibou", "Écureuil"];
export function monNom(): string {
    let n = localStorage.getItem("drive-nom");
    if (!n) localStorage.setItem("drive-nom", (n = ANIMAUX[Math.floor(Math.random() * ANIMAUX.length)]));
    return n;
}

// Liaison d'un document Yjs avec le serveur : réception par SSE, envoi par POST, reprise automatique après une coupure
export function useSalle(chemin: string, jeton: string | undefined, ecriture: boolean) {
    const [salle, setSalle] = useState<Salle | null>(null);
    const [etat, setEtat] = useState<EtatLien>("ouverture");
    const [erreur, setErreur] = useState("");
    const [souci, setSouci] = useState("");
    const [ou, setOu] = useState(chemin);
    const [gens, setGens] = useState<Personne[]>([]);

    useEffect(() => {
        const doc = new Y.Doc(),
            presence = new Awareness(doc),
            id = idLong();
        let f = chemin,
            epoque = "",
            file: Uint8Array[] = [],
            enCours = false,
            fini = false,
            pret = false,
            rates = 0,
            dernier = Date.now();
        let es: EventSource | undefined,
            tEnvoi: ReturnType<typeof setTimeout> | undefined,
            tPres: ReturnType<typeof setTimeout> | undefined,
            tReprise: ReturnType<typeof setTimeout> | undefined;
        const bouge = new Set<number>();
        const arrete = (m: string) => {
            fini = true;
            es?.close();
            setErreur(m);
        };
        const poste = (quoi: string, u: Uint8Array, keepalive = false) =>
            fetch(url("salle", jeton, { f, id, quoi, epoque }), {
                method: "POST",
                body: u as Uint8Array<ArrayBuffer>,
                keepalive,
                headers: { "Content-Type": "application/octet-stream" },
            });
        async function envoie() {
            if (enCours || !file.length || fini || !pret) return;
            enCours = true;
            const u = Y.mergeUpdates(file);
            file = [];
            let repris = true;
            try {
                const r = await poste("maj", u);
                if (r.ok) {
                    rates = 0;
                    repris = false;
                    if (!file.length) setEtat("enregistre");
                } else if (r.status < 500 && r.status !== 429) {
                    const m = (await r.json().catch(() => null))?.erreur;
                    arrete(m ?? "Le serveur a refusé la modification.");
                }
            } catch {}
            enCours = false;
            if (fini) return;
            if (repris) {
                file.unshift(u);
                setEtat("coupe");
                tEnvoi = setTimeout(envoie, Math.min(15000, 1000 * 2 ** rates++));
            } else if (file.length) tEnvoi = setTimeout(envoie, 40);
        }
        doc.on("update", (u: Uint8Array, origine: unknown) => {
            if (origine === "serveur" || !ecriture) return;
            file.push(u);
            if (pret) setEtat((e) => (e === "coupe" ? e : "envoi"));
            if (!enCours) {
                clearTimeout(tEnvoi);
                tEnvoi = setTimeout(envoie, 40);
            }
        });
        presence.setLocalStateField("user", { name: monNom(), color: COULEURS[doc.clientID % COULEURS.length] });
        const liste = () =>
            setGens((av) => {
                const l = [...presence.getStates()]
                    .filter(([, s]) => s.user)
                    .map(([i, s]) => ({
                        id: i,
                        nom: String(s.user.name).slice(0, 40),
                        couleur: /^#[0-9a-f]{6}$/i.test(s.user.color) ? s.user.color : "#555555",
                        moi: i === doc.clientID,
                    }));
                return JSON.stringify(l) === JSON.stringify(av) ? av : l;
            });
        presence.on("update", ({ added, updated, removed }: Record<string, number[]>, origine: unknown) => {
            liste();
            if (origine === "serveur") return;
            for (const c of [...added, ...updated, ...removed]) if (c === doc.clientID) bouge.add(c);
            if (!pret || tPres || !bouge.size) return;
            tPres = setTimeout(() => {
                tPres = undefined;
                bouge.clear();
                void poste("presence", encodeAwarenessUpdate(presence, [doc.clientID])).catch(() => {});
            }, 90);
        });
        const donnee = (e: Event) => JSON.parse((e as MessageEvent).data);
        function ouvre() {
            es?.close();
            if (fini) return;
            dernier = Date.now();
            const s = (es = new EventSource(url("salle", jeton, { f, id })));
            s.addEventListener("coeur", () => (dernier = Date.now()));
            s.addEventListener("debut", (e) => {
                dernier = Date.now();
                const d = donnee(e) as { epoque: string; etat: string; presence: string | null };
                if (epoque && epoque !== d.epoque)
                    return arrete("Ce fichier a été remplacé entre-temps. Rechargez la page.");
                epoque = d.epoque;
                const u = u8(d.etat);
                Y.applyUpdate(doc, u, "serveur");
                // ce que le serveur n'a pas encore (modifications faites pendant une coupure)
                const reste = Y.encodeStateAsUpdate(doc, Y.encodeStateVectorFromUpdate(u));
                file = ecriture && pret && reste.length > 2 ? [reste] : [];
                pret = true;
                if (d.presence) applyAwarenessUpdate(presence, u8(d.presence), "serveur");
                setSalle({ doc, presence });
                setSouci("");
                setEtat(file.length ? "envoi" : "enregistre");
                void poste("presence", encodeAwarenessUpdate(presence, [doc.clientID])).catch(() => {});
                void envoie();
            });
            s.addEventListener("maj", (e) => {
                dernier = Date.now();
                Y.applyUpdate(doc, u8(donnee(e)), "serveur");
            });
            s.addEventListener("presence", (e) => applyAwarenessUpdate(presence, u8(donnee(e)), "serveur"));
            s.addEventListener("souci", (e) => setSouci(donnee(e)));
            s.addEventListener("chemin", (e) => setOu((f = donnee(e))));
            s.addEventListener("parti", (e) => arrete(donnee(e)));
            s.onerror = async () => {
                if (es !== s || fini) return;
                if (pret) setEtat("coupe");
                if (s.readyState !== EventSource.CLOSED) return;
                // flux refusé : on demande la raison
                const c = new AbortController();
                try {
                    const r = await fetch(url("salle", jeton, { f, id }), { signal: c.signal });
                    if (!r.ok && r.status < 500)
                        return arrete((await r.json().catch(() => null))?.erreur ?? "Ouverture impossible.");
                } catch {
                } finally {
                    c.abort();
                }
                clearTimeout(tReprise);
                tReprise = setTimeout(ouvre, 3000);
            };
        }
        ouvre();
        const veille = setInterval(() => {
            if (Date.now() - dernier > 50000) ouvre();
        }, 10000);
        const reveil = () => {
            if (document.visibilityState === "visible" && Date.now() - dernier > 25000) ouvre();
        };
        const depart = (e: BeforeUnloadEvent) => {
            if (file.length || enCours) e.preventDefault();
        };
        const cache = () => {
            if (file.length && pret) void poste("maj", Y.mergeUpdates(file), true).catch(() => {});
        };
        document.addEventListener("visibilitychange", reveil);
        window.addEventListener("beforeunload", depart);
        window.addEventListener("pagehide", cache);
        return () => {
            cache();
            fini = true;
            es?.close();
            clearInterval(veille);
            [tEnvoi, tPres, tReprise].forEach(clearTimeout);
            document.removeEventListener("visibilitychange", reveil);
            window.removeEventListener("beforeunload", depart);
            window.removeEventListener("pagehide", cache);
            removeAwarenessStates(presence, [doc.clientID], "serveur");
            presence.destroy();
            doc.destroy();
            setSalle(null);
            setEtat("ouverture");
        };
    }, [chemin, jeton, ecriture]);
    return { salle, etat, erreur, souci, chemin: ou, gens };
}
