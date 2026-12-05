import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import Nav from "@/components/Nav";
import { StoreProvider } from "@/lib/store";
import "./globals.css";

const font = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-main" });

export const metadata: Metadata = {
  title: "HalalPath",
  description: "Find the cheapest way to go halal, and whether halal certification is worth it for your F&B business.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={font.variable}>
      <body>
        <StoreProvider>
          <Nav />
          <main className="band">{children}</main>
          <footer className="foot band">
            <span>Prototype for the ATOX × TAMAPUSC Malaysia AI Hackathon 2026.</span>
            <span>Figures are placeholders, not JAKIM guidance. Sample data is fictional.</span>
          </footer>
        </StoreProvider>
      </body>
    </html>
  );
}
