"use client";
import type { Element, Role } from "@/lib/drive/types";
import Visionneuse from "./Visionneuse";

const rien = () => {};
export default function FichierSeul({ e, jeton, role }: { e: Element; jeton: string; role: Role }) {
    return (
        <Visionneuse
            seul
            e={e}
            l={[e]}
            jeton={jeton}
            role={role}
            tags={e.tags}
            va={rien}
            menu={() => []}
            taguer={rien}
            partager={rien}
        />
    );
}
