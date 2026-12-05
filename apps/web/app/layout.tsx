import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Escoramento.com",
  description: "Solicitações de locação de equipamentos"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
