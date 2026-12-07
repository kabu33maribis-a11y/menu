import type { MetadataRoute } from "next";

/** ホーム画面に追加したとき（PWA）の設定。iPhone で通知を受けるにはホーム画面追加が必須 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "献立記録",
    short_name: "献立記録",
    description: "2人の献立記録と統計",
    lang: "ja",
    start_url: "/",
    display: "standalone",
    background_color: "#fdf8f3",
    theme_color: "#e07a4a",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}
