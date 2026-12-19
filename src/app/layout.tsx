import type { Metadata, Viewport } from "next";
import { Dela_Gothic_One, M_PLUS_Rounded_1c } from "next/font/google";
import "./globals.css";

const display = Dela_Gothic_One({
  variable: "--font-display",
  weight: "400",
  subsets: ["latin"],
  preload: false,
  display: "swap",
});

const ui = M_PLUS_Rounded_1c({
  variable: "--font-ui",
  weight: ["500", "700", "800", "900"],
  subsets: ["latin"],
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  title: "ぶたのしっぽ オンライン",
  description: "めくって、そろえて、ブヒッ！ 友だちとオンラインで遊べるトランプゲーム「ぶたのしっぽ」",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#13091a",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${display.variable} ${ui.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
