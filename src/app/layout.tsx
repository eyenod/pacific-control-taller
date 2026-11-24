import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Control del taller · Pacific Woodworks",
  icons: { icon: "/marca/pacific-logo-emblema-rojo.svg" },
};

export const viewport: Viewport = { themeColor: "#bb1616", width: "device-width", initialScale: 1 };

export default function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
