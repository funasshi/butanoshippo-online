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

const SITE_URL = process.env.SITE_URL ?? "https://butanoshippo-online-stlclcpj5q-an.a.run.app";
const TITLE = "ぶたのしっぽ オンライン";
const DESCRIPTION = "めくって、そろえて、ブヒッ！ 友だちとオンラインで遊べるトランプゲーム「ぶたのしっぽ」。登録不要・無料、2〜6人で遊べます。";

export const metadata: Metadata = {
  // OGP 画像などを絶対 URL にするための基準
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: TITLE,
  appleWebApp: { title: "ぶたのしっぽ", capable: true, statusBarStyle: "black-translucent" },
  openGraph: {
    type: "website",
    siteName: TITLE,
    title: TITLE,
    description: DESCRIPTION,
    locale: "ja_JP",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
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
