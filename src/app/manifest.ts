import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/seniors",
    name: "Seniors",
    short_name: "Seniors",
    description: "Your school's learning platform.",
    start_url: "/seniors",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/seniors/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/seniors/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
