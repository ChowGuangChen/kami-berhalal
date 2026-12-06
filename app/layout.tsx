import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist } from "next/font/google";
import Nav from "@/components/Nav";
import Reveal from "@/components/Reveal";
import { StoreProvider } from "@/lib/store";
import "./globals.css";

const body = Geist({ subsets: ["latin"], variable: "--font-main" });
const head = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-head" });

export const metadata: Metadata = {
  title: "Kami Ber-Halal",
  description: "Find the cheapest way to go halal, and whether halal certification is worth it for your F&B business.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${head.variable}`}>
      <head>
        {/* Clash Grotesk (Indian Type Foundry, free licence via Fontshare) for headings; Bricolage Grotesque is the fallback. */}
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=clash-grotesk@400,500,600&display=swap" />
      </head>
      <body>
        <div className="grain" aria-hidden="true"><div className="grain__layer" /></div>
        <StoreProvider>
          <Nav />
          <main className="band">{children}</main>
          <footer className="foot band">
            <span>Prototype for the ATOX × TAMAPUSC Malaysia AI Hackathon 2026.</span>
            <span>Estimates, not JAKIM guidance. Sample data is fictional.</span>
          </footer>
          <Reveal />
        </StoreProvider>
      </body>
    </html>
  );
}
