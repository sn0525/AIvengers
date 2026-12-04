import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AIvengers",
  description:
    "5 体の専門 AI と議論し、根拠を確認しながら設計を進めるワークスペース",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="flex min-h-full flex-col overflow-x-hidden bg-paper text-ink">
        {children}
      </body>
    </html>
  );
}
