import type { Metadata } from "next";
import Link from "next/link";
import { Aura } from "@/components/Aura";
import { Faq } from "@/components/Faq";
import { Scramble } from "@/components/Scramble";
import { Studio } from "@/components/Studio";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Studio",
  description:
    "Put any image inside a QR code that still scans. Add a picture, mark the subject and download a PNG. Free, and nothing leaves your browser.",
};

export default function Page() {
  return (
    <main className="studio-page">
      <div className="backdrop">
        <Aura />
      </div>
      <header className="studio-header">
        <Link href="/" className="mono">
          <Scramble>{`← ${site.name}`}</Scramble>
        </Link>
        <a href={site.author.url} target="_blank" rel="noopener" className="mono">
          <Scramble>{`By ${site.author.name} ↗`}</Scramble>
        </a>
      </header>
      <h1 className="sr-only">Make your own</h1>
      <Studio />
      <Faq />
    </main>
  );
}
