import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Martian_Mono } from "next/font/google";
import { Cursor } from "@/components/Cursor";
import { site } from "@/lib/site";
import "./globals.css";

const sans = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });
const mono = Martian_Mono({ variable: "--font-martian", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: `${site.name} · ${site.headline}`, template: `%s · ${site.name}` },
  description: site.description,
};

export const viewport: Viewport = { themeColor: "#dbeafb" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        {children}
        <Cursor />
      </body>
    </html>
  );
}
