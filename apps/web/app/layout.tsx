import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Header } from "../components/header";
import { AdminProvider } from "../features/admin/admin-context";
import { Footer } from "../components/footer";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jetBrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Escoramento.com",
  description: "Solicitações e Operações"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${jetBrainsMono.variable}`}>
      <body>
        <AdminProvider>
          <Header />
          <main className="shell">{children}</main>
        </AdminProvider>
        <Footer />
      </body>
    </html>
  );
}
