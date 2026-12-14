import type { Metadata, Viewport } from "next";
import { Geist, Playfair_Display } from "next/font/google";
import { AvisoConexion } from "@/components/aviso-conexion";
import { RegistrarServiceWorker } from "@/components/registrar-sw";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const marca = Playfair_Display({
  variable: "--font-marca",
  subsets: ["latin"],
  weight: ["500", "600"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? process.env.URL ?? "http://localhost:3000"),
  title: {
    default: "Gery Collection",
    template: "%s · Gery Collection",
  },
  description: "Elegancia en cada Detalle",
  applicationName: "Gery Collection",
  appleWebApp: {
    capable: true,
    title: "Gery",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#fbf8f3",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} ${marca.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <AvisoConexion />
        {children}
        <RegistrarServiceWorker />
      </body>
    </html>
  );
}
