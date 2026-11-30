import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./base-v7.css";
import "./refino-v7.css";
import "./editorial-v7.css";
import "./geometria-v7.css";
import "./theme-v7.css";

export const metadata: Metadata = {
  title: "Portal Municipal",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="bg-background text-foreground font-sans">{children}</body>
    </html>
  );
}
