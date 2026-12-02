export const SERVICES = {
    amazonMusic: { label: "Amazon Music" },
    spotify: { label: "Spotify" },
    youtube: { label: "YouTube" },
};
export const isService = (v) => typeof v === "string" && v in SERVICES;
export const isRole = (v) => v === "source" || v === "dest";
