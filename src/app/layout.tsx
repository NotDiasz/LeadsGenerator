import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gerador de Leads",
  description: "Gere leads qualificados para o seu negócio",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased min-h-screen bg-gradient-to-b from-slate-50 to-slate-100">
        {children}
      </body>
    </html>
  );
}
