import { ImageResponse } from "next/og";

/** アプリアイコン（お椀と湯気）。favicon・ホーム画面・通知アイコンで共用 */
export function renderAppIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#e07a4a",
        }}
      >
        <svg width={size * 0.68} height={size * 0.68} viewBox="0 0 64 64" fill="none">
          <path
            d="M24 8c-3 4 3 6 0 10M32 6c-3 4 3 7 0 12M40 8c-3 4 3 6 0 10"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path d="M6 28h52c0 14-11.6 24-26 24S6 42 6 28z" fill="#ffffff" />
          <rect x="22" y="53" width="20" height="5" rx="2.5" fill="#ffffff" />
        </svg>
      </div>
    ),
    { width: size, height: size }
  );
}
