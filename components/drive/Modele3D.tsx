"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Attente } from "./Vues";

async function charge(ext: string, b: ArrayBuffer): Promise<THREE.Object3D> {
    const mat = () =>
        new THREE.MeshStandardMaterial({ color: 0xb8c4d0, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide });
    const geo = (g: THREE.BufferGeometry) => {
        if (!g.attributes.normal) g.computeVertexNormals();
        const m = mat();
        if (g.attributes.color) {
            m.vertexColors = true;
            m.color.set(0xffffff);
        }
        return g.index || ext === "stl"
            ? new THREE.Mesh(g, m)
            : new THREE.Points(
                  g,
                  new THREE.PointsMaterial({
                      size: 1.5,
                      sizeAttenuation: false,
                      color: 0x5f6368,
                      vertexColors: !!g.attributes.color,
                  }),
              );
    };
    const t = () => new TextDecoder().decode(b);
    if (ext === "stl") return geo(new (await import("three/examples/jsm/loaders/STLLoader.js")).STLLoader().parse(b));
    if (ext === "ply") return geo(new (await import("three/examples/jsm/loaders/PLYLoader.js")).PLYLoader().parse(b));
    if (ext === "3mf") return new (await import("three/examples/jsm/loaders/3MFLoader.js")).ThreeMFLoader().parse(b);
    if (ext === "fbx") return new (await import("three/examples/jsm/loaders/FBXLoader.js")).FBXLoader().parse(b, "");
    if (ext === "dae")
        return new (await import("three/examples/jsm/loaders/ColladaLoader.js")).ColladaLoader().parse(t(), "")!.scene;
    if (ext === "obj") {
        const o = new (await import("three/examples/jsm/loaders/OBJLoader.js")).OBJLoader().parse(t());
        o.traverse((x) => x instanceof THREE.Mesh && (x.material = mat()));
        return o;
    }
    return (await new (await import("three/examples/jsm/loaders/GLTFLoader.js")).GLTFLoader().parseAsync(b, "")).scene;
}
export default function Modele3D({
    src,
    ext,
    taille,
    secours,
}: {
    src: string;
    ext: string;
    taille: number;
    secours: ReactNode;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const [etat, setEtat] = useState<"charge" | "pret" | "rate">("charge");
    const [dim, setDim] = useState("");
    useEffect(() => {
        const d = ref.current!,
            c = new AbortController();
        let boucle = 0,
            jette = () => {};
        (async () => {
            if (taille > 400e6) throw new Error("trop gros");
            const r = await fetch(src, { signal: c.signal });
            if (!r.ok) throw new Error("introuvable");
            const o = await charge(ext, await r.arrayBuffer());
            if (c.signal.aborted) return;
            const haut = ["stl", "3mf", "ply", "obj"].includes(ext); // formats d'impression : l'axe vertical est Z
            const g = new THREE.Group();
            g.add(o);
            if (haut) g.rotation.x = -Math.PI / 2;
            g.updateMatrixWorld(true);
            const b = new THREE.Box3().setFromObject(g),
                s = b.getSize(new THREE.Vector3()),
                m = b.getCenter(new THREE.Vector3()),
                R = s.length() / 2 || 1;
            g.position.sub(m);
            if (haut)
                setDim([s.x, s.z, s.y].map((x) => x.toLocaleString("fr", { maximumFractionDigits: 1 })).join(" × "));
            const sc = new THREE.Scene(),
                cam = new THREE.PerspectiveCamera(40, 1, R / 200, R * 50),
                rd = new THREE.WebGLRenderer({ antialias: true });
            sc.background = new THREE.Color(0xf8f9fa);
            sc.add(g, new THREE.HemisphereLight(0xffffff, 0xa0a4a8, 2.2));
            const l = new THREE.DirectionalLight(0xffffff, 2);
            l.position.set(1, 1.5, 1);
            cam.add(l);
            sc.add(cam);
            cam.position.set(R * 1.6, R * 1.2, R * 2.2);
            rd.setPixelRatio(Math.min(2, devicePixelRatio));
            d.append(rd.domElement);
            const ct = new OrbitControls(cam, rd.domElement);
            let sale = true;
            ct.enableDamping = true;
            ct.addEventListener("change", () => (sale = true));
            const ob = new ResizeObserver(() => {
                rd.setSize(d.clientWidth, d.clientHeight);
                cam.aspect = d.clientWidth / Math.max(1, d.clientHeight);
                cam.updateProjectionMatrix();
                sale = true;
            });
            ob.observe(d);
            const tour = () => {
                boucle = requestAnimationFrame(tour);
                ct.update();
                if (sale) rd.render(sc, cam);
                sale = false;
            };
            tour();
            jette = () => {
                ob.disconnect();
                ct.dispose();
                o.traverse((x) => x instanceof THREE.Mesh && x.geometry.dispose());
                rd.dispose();
                rd.domElement.remove();
            };
            setEtat("pret");
        })().catch(() => !c.signal.aborted && setEtat("rate"));
        return () => {
            c.abort();
            cancelAnimationFrame(boucle);
            jette();
        };
    }, [src, ext, taille]);
    if (etat === "rate") return secours;
    return (
        <div className="relative size-full">
            <div ref={ref} className="absolute inset-0" />
            {etat === "charge" && <Attente />}
            {dim && <span className="absolute bottom-3 left-4 text-xs text-[#5f6368]">{dim} (unités du fichier)</span>}
        </div>
    );
}
