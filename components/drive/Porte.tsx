"use client";
import { useState } from "react";
import { fais, message } from "./client";
import { Bouton, champ } from "./ui";

export default function Porte() {
    const [m, setM] = useState("");
    const [err, setErr] = useState("");
    const [occupe, setOccupe] = useState(false);
    return (
        <main className="flex min-h-dvh items-center justify-center bg-white p-6">
            <form
                className="w-full max-w-sm space-y-5 rounded-3xl border border-[#dadce0] p-8"
                onSubmit={async (e) => {
                    e.preventDefault();
                    setOccupe(true);
                    try {
                        await fais("connexion", undefined, { motdepasse: m });
                        location.reload();
                    } catch (x) {
                        setErr(message(x));
                        setOccupe(false);
                    }
                }}
            >
                <h1 className="text-2xl">Drive</h1>
                <input
                    type="password"
                    autoComplete="current-password"
                    autoFocus
                    value={m}
                    onChange={(e) => setM(e.target.value)}
                    placeholder="Mot de passe"
                    aria-label="Mot de passe"
                    className={champ}
                />
                {err && <p className="text-sm text-[#b3261e]">{err}</p>}
                <Bouton type="submit" plein disabled={!m || occupe} className="w-full">
                    {occupe ? "Vérification…" : "Entrer"}
                </Bouton>
            </form>
        </main>
    );
}
