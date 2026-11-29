import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Axon",
    short_name: "Axon",
    description: "Your doctor's reasoning, remembered.",
    start_url: "/",
    display: "standalone",
    background_color: "#EEF5FC",
    theme_color: "#6CA4DE",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
