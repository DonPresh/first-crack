import type { Metadata, Viewport } from "next";
import "@/styles/base.css";
import "@/styles/loader.css";
import "@/styles/gate.css";
import "@/styles/ritual.css";
import "@/styles/museum.css";
import "@/styles/collection.css";
import "@/styles/brew.css";
import "@/styles/booth.css";

export const metadata: Metadata = {
  title: "First Crack · A Museum of the Bean",
  description: "An interactive coffee experience for people who take it seriously.",
};

export const viewport: Viewport = {
  themeColor: "#14120F",
};

const FONTS =
  "https://fonts.googleapis.com/css2?family=Familjen+Grotesk:ital,wght@0,400..700;1,400..700&family=JetBrains+Mono:wght@400;500&display=swap";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={FONTS} />
      </head>
      {/* The page stays locked (no scrolling) until the visitor enters the museum. */}
      <body className="locked">{children}</body>
    </html>
  );
}
