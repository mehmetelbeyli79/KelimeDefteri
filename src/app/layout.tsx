import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Hafıza Defteri – İngilizce Kelime Çalışma",
  description: "5. sınıf öğrencileri için İngilizce kelime ezberleme, telaffuz ve cümle kurma uygulaması.",
  appleWebApp: { capable: true, title: "Hafıza Defteri", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#4f46e5",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={nunito.variable}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
