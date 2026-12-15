import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    async redirects() {
        return [
            // ancien nom du sous-site (When the human is away)
            { source: "/WhenTheHumanIsAway", destination: "/HumanAway", permanent: true },
            // ancien nom du sous-site (Life Drawing, ex-ADR)
            { source: "/ADR", destination: "/LifeDrawing", permanent: true },
            { source: "/ADR/:path*", destination: "/LifeDrawing/:path*", permanent: true },
            // ancien nom du dossier du projet (Root_BolzaBoxes) : les liens directs vers les médias restent valables
            {
                source: "/api/media/Crafts/Workshop/Root_BolzaBoxes/:path*",
                destination: "/api/media/Crafts/Workshop/RootBolzaBoxes/:path*",
                permanent: true,
            },
        ];
    },
};

export default nextConfig;
