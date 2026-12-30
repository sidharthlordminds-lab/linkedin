import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CIT",
    short_name: "CIT",
    description: "Your business workspace, LinkedIn publishing and AI tools in one place.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#201d1a",
    theme_color: "#201d1a",
    icons: [
      { src: "/cit-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/cit-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/cit-icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
