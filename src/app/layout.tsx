import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import AppShell from "@/components/AppShell";
import DemoSeedBootstrap from "@/components/DemoSeedBootstrap";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Axon",
  description: "Your doctor's reasoning, remembered.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#EEF5FC",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plusJakartaSans.variable} min-h-full antialiased`}>
      <body className="min-h-dvh bg-[#EEF5FC] text-[#0F172A]">
        <DemoSeedBootstrap />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
