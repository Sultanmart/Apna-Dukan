
import type { Metadata, Viewport } from "next";
import "./globals.css";
import PWARegister from "./components/PWARegister";
import LaunchSplash from "./components/LaunchSplash";

export const metadata: Metadata = {
  title: "Apna Dukan | Online Grocery Shopping",
  description: "Apna Dukan - Har Ghar Ki Zaroorat, Ab Aur Bhi Aasaan!",
  applicationName: "Apna Dukan",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Apna Dukan",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#159447",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="hi">
      <body><PWARegister /><LaunchSplash />{children}</body>
    </html>
  );
}
