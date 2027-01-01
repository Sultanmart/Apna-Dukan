import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Apna Dukan Delivery",
  description: "Apna Dukan Delivery Partner App",
  applicationName: "Apna Dukan Delivery",
  manifest: "/delivery/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Apna Delivery",
  },
};

export default function DeliveryLoginLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
