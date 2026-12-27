import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Editeur from "@/components/drive/Editeur";
import LienMort from "@/components/drive/LienMort";
import Porte from "@/components/drive/Porte";
import Reprise from "@/components/drive/Reprise";
import { accesParJeton, estAdmin } from "@/lib/drive/acces";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: PageProps<"/drive/editer">) {
    const q = await searchParams;
    const f = [q.f].flat()[0],
        p = [q.p].flat()[0];
    if (!f) {
        // Adresse arrivée sans nom de fichier : on garde de quoi comprendre d'où elle vient (jamais la valeur du jeton)
        const h = await headers();
        console.warn(
            "[drive] éditeur ouvert sans fichier",
            JSON.stringify({
                quand: new Date().toISOString(),
                parametres: Object.keys(q),
                navigateur: h.get("user-agent"),
                origine: h.get("sec-fetch-site"),
                geste: h.get("sec-fetch-user"),
                rsc: h.has("rsc"),
            }),
        );
    }
    if (p) {
        const a = await accesParJeton(p);
        if (!a) return <LienMort />;
        if (!f) redirect(`/drive/p/${encodeURIComponent(p)}`);
        return <Editeur chemin={f} jeton={p} role={a.role} seul={!!a.seul} />;
    }
    if (!(await estAdmin())) return <Porte />;
    return f ? <Editeur chemin={f} role="admin" /> : <Reprise />;
}
