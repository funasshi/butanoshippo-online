import type { MetadataRoute } from "next";

// ホーム画面に追加したときのアプリ情報
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ぶたのしっぽ オンライン",
    short_name: "ぶたのしっぽ",
    description: "めくって、そろえて、ブヒッ！ 友だちとオンラインで遊べるトランプゲーム",
    start_url: "/",
    display: "standalone",
    background_color: "#13091a",
    theme_color: "#13091a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
