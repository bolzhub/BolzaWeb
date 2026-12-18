// Genres de fichiers (utilisable côté serveur et côté navigateur)
export type Genre =
    | "dossier"
    | "document"
    | "tableur"
    | "presentation"
    | "image"
    | "video"
    | "audio"
    | "pdf"
    | "word"
    | "excel"
    | "powerpoint"
    | "bureau"
    | "markdown"
    | "html"
    | "texte"
    | "archive"
    | "modele3d"
    | "police"
    | "autre";

const E: Record<string, [Genre, string]> = {};
const def = (genre: Genre, types: Record<string, string>) => {
    for (const [ext, mime] of Object.entries(types)) E[ext] = [genre, mime];
};
def("document", { bdoc: "application/json" });
def("tableur", { bsheet: "application/json" });
def("presentation", { bslides: "application/json" });
def("image", {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    webp: "image/webp",
    avif: "image/avif",
    svg: "image/svg+xml",
    bmp: "image/bmp",
    ico: "image/x-icon",
    heic: "image/heic",
    heif: "image/heif",
    tif: "image/tiff",
    tiff: "image/tiff",
    psd: "image/vnd.adobe.photoshop",
    tga: "image/x-tga",
    exr: "image/x-exr",
    hdr: "image/vnd.radiance",
    dds: "image/vnd-ms.dds",
    jxl: "image/jxl",
    jp2: "image/jp2",
    ppm: "image/x-portable-pixmap",
});
def("video", {
    mp4: "video/mp4",
    m4v: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    mkv: "video/x-matroska",
    avi: "video/x-msvideo",
    ogv: "video/ogg",
    mpg: "video/mpeg",
    mpeg: "video/mpeg",
    wmv: "video/x-ms-wmv",
    flv: "video/x-flv",
    "3gp": "video/3gpp",
    mts: "video/mp2t",
    m2ts: "video/mp2t",
});
def("audio", {
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    aac: "audio/aac",
    wav: "audio/wav",
    flac: "audio/flac",
    ogg: "audio/ogg",
    oga: "audio/ogg",
    opus: "audio/ogg",
    aif: "audio/aiff",
    aiff: "audio/aiff",
    wma: "audio/x-ms-wma",
    amr: "audio/amr",
    weba: "audio/webm",
});
def("pdf", { pdf: "application/pdf" });
def("word", { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
def("excel", {
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    xls: "application/vnd.ms-excel",
    xlsm: "application/vnd.ms-excel",
    xlsb: "application/vnd.ms-excel",
    ods: "application/vnd.oasis.opendocument.spreadsheet",
    csv: "text/csv",
    tsv: "text/tab-separated-values",
});
def("powerpoint", { pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
def("bureau", {
    doc: "application/msword",
    odt: "application/vnd.oasis.opendocument.text",
    rtf: "application/rtf",
    ppt: "application/vnd.ms-powerpoint",
    odp: "application/vnd.oasis.opendocument.presentation",
    odg: "application/vnd.oasis.opendocument.graphics",
    pages: "application/zip",
    key: "application/zip",
    numbers: "application/zip",
});
def("markdown", { md: "text/markdown", markdown: "text/markdown" });
def("html", { html: "text/html", htm: "text/html" });
for (const ext of (
    "txt log json jsonc json5 yaml yml toml ini conf cfg env xml css scss less js mjs cjs ts tsx jsx py rb go rs c h cpp hpp cc cs java kt swift php pl lua sh bash zsh fish " +
    "ps1 bat sql r jl hs ml ex erl clj scala dart vue svelte astro tex bib srt vtt ass lrc cho eml ics vcf gcode nfo diff patch cmake glsl frag vert desktop service abc ly rst adoc org"
).split(" "))
    E[ext] = ["texte", "text/plain"];
def("archive", {
    zip: "application/zip",
    cbz: "application/zip",
    epub: "application/epub+zip",
    jar: "application/zip",
    apk: "application/zip",
    "7z": "application/x-7z-compressed",
    rar: "application/vnd.rar",
    tar: "application/x-tar",
    gz: "application/gzip",
    tgz: "application/gzip",
    xz: "application/x-xz",
    zst: "application/zstd",
    bz2: "application/x-bzip2",
});
def("modele3d", {
    stl: "model/stl",
    obj: "model/obj",
    glb: "model/gltf-binary",
    gltf: "model/gltf+json",
    "3mf": "model/3mf",
    ply: "model/ply",
    fbx: "application/octet-stream",
    dae: "model/vnd.collada+xml",
});
def("police", { ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2" });

export const extension = (nom: string) => {
    const i = nom.lastIndexOf(".");
    return i > 0 ? nom.slice(i + 1).toLowerCase() : "";
};
export const genreDe = (nom: string): Genre => E[extension(nom)]?.[0] ?? "autre";
export const mimeDe = (nom: string) => E[extension(nom)]?.[1] ?? "application/octet-stream";

export const EXT_COLLAB = { document: "bdoc", tableur: "bsheet", presentation: "bslides" } as const;
export type TypeCollab = keyof typeof EXT_COLLAB;
export const estCollab = (g: Genre): g is TypeCollab => g in EXT_COLLAB;
// Fichiers modifiables dans l'éditeur de texte
export const estTexte = (nom: string) =>
    ["texte", "markdown", "html"].includes(genreDe(nom)) || ["csv", "tsv", "svg"].includes(extension(nom));
export const estModifiable = (nom: string) => estCollab(genreDe(nom)) || estTexte(nom);

// Nom affiché : l'extension des documents du drive est masquée
export const nomAffiche = (nom: string) => nom.replace(/\.(bdoc|bsheet|bslides)$/i, "");

export const LIBELLES: Record<Genre, string> = {
    dossier: "Dossier",
    document: "Document",
    tableur: "Feuille de calcul",
    presentation: "Présentation",
    image: "Image",
    video: "Vidéo",
    audio: "Audio",
    pdf: "PDF",
    word: "Word",
    excel: "Tableau",
    powerpoint: "PowerPoint",
    bureau: "Bureautique",
    markdown: "Markdown",
    html: "Page web",
    texte: "Texte",
    archive: "Archive",
    modele3d: "Modèle 3D",
    police: "Police",
    autre: "Fichier",
};
