import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/delivery",
    name: "Apna Dukan Delivery",
    short_name: "Apna Delivery",
    description: "Apna Dukan Delivery Partner App",
    start_url: "/delivery-login",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#087443",
    icons: [{ src: "/logo.webp", sizes: "512x512", type: "image/webp", purpose: "any" }],
  };
}
