import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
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
  maximumScale: 1,
  themeColor: "#EEF5FC",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plusJakartaSans.variable} h-full antialiased`}>
      <body className="min-h-dvh flex flex-col">
        <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden bg-[#EEF5FC] shadow-2xl sm:my-4 sm:rounded-[36px]">
          <DemoSeedBootstrap />
          {children}
        </div>
      </body>
    </html>
  );
}
