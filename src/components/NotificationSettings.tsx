"use client";

import { useEffect, useState, useTransition } from "react";
import {
  getPushPreferences,
  removePushSubscription,
  savePushSubscription,
  sendTestPush,
  updatePushPreferences,
  type PushPreferences,
} from "@/lib/actions/push";

type Status =
  | "loading"
  | "unsupported"
  | "ios-install"
  | "unconfigured"
  | "denied"
  | "off"
  | "on";

const DEFAULT_PREFS: PushPreferences = { reminder: true, suggest: true };

// 時刻は vercel.json の crons と合わせる（Vercel 無料プランでは指定時刻から最大1時間ずれる）
const KIND_OPTIONS: { key: keyof PushPreferences; label: string; description: string }[] = [
  {
    key: "suggest",
    label: "献立の提案",
    description: "毎日17時ごろ、夕食が未記録なら候補を3つお知らせ",
  },
  {
    key: "reminder",
    label: "記録忘れリマインダー",
    description: "毎日21時ごろ、夕食が未記録ならお知らせ",
  },
];

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

async function getCurrentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export function NotificationSettings({ vapidPublicKey }: { vapidPublicKey: string | null }) {
  const [status, setStatus] = useState<Status>("loading");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<PushPreferences>(DEFAULT_PREFS);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const supported =
        "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        setStatus(isIos() && !isStandalone() ? "ios-install" : "unsupported");
        return;
      }
      if (!vapidPublicKey) {
        setStatus("unconfigured");
        return;
      }
      if (Notification.permission === "denied") {
        setStatus("denied");
        return;
      }

      const sub = await getCurrentSubscription();
      if (!sub) {
        if (!cancelled) setStatus("off");
        return;
      }

      // 端末側は購読済みだがサーバーに登録がない（DB リセット等）場合は登録し直す
      let saved = await getPushPreferences(sub.endpoint);
      if (!saved) {
        saved = DEFAULT_PREFS;
        await savePushSubscription(sub.toJSON(), saved);
      }
      if (cancelled) return;
      setEndpoint(sub.endpoint);
      setPrefs(saved);
      setStatus("on");
    })().catch(() => {
      if (!cancelled) setStatus("off");
    });

    return () => {
      cancelled = true;
    };
  }, [vapidPublicKey]);

  const enable = () => {
    if (!vapidPublicKey) return;
    setMessage(null);
    startTransition(async () => {
      try {
        // iOS ではクリック直後に呼ぶ必要があるため最初に許可を求める
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setStatus(permission === "denied" ? "denied" : "off");
          return;
        }

        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
          }));

        await savePushSubscription(sub.toJSON(), prefs);
        setEndpoint(sub.endpoint);
        setStatus("on");
        setMessage("この端末で通知を受け取ります");
      } catch (err) {
        setMessage(err instanceof Error ? err.message : "有効にできませんでした");
      }
    });
  };

  const disable = () => {
    setMessage(null);
    startTransition(async () => {
      try {
        const sub = await getCurrentSubscription();
        if (sub) {
          await removePushSubscription(sub.endpoint);
          await sub.unsubscribe();
        }
        setEndpoint(null);
        setStatus("off");
      } catch (err) {
        setMessage(err instanceof Error ? err.message : "無効にできませんでした");
      }
    });
  };

  const togglePref = (key: keyof PushPreferences) => {
    if (!endpoint) return;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    startTransition(async () => {
      await updatePushPreferences(endpoint, next);
    });
  };

  const test = () => {
    if (!endpoint) return;
    setMessage(null);
    startTransition(async () => {
      const result = await sendTestPush(endpoint);
      setMessage(result.message);
      if (!result.ok) {
        setEndpoint(null);
        setStatus("off");
      }
    });
  };

  return (
    <section className="card card-compact">
      <div className="settings-toolbar">
        <div className="settings-toolbar-left">
          <h3 className="settings-section-title">通知</h3>
          {status === "on" && <span className="badge badge-home badge-xs">この端末で受信中</span>}
        </div>
      </div>

      {status === "loading" && <p className="notify-note">確認中…</p>}

      {status === "unsupported" && (
        <p className="notify-note">このブラウザはプッシュ通知に対応していません。</p>
      )}

      {status === "ios-install" && (
        <p className="notify-note">
          iPhone / iPad では、Safari の共有ボタン →「ホーム画面に追加」で追加したアプリから開くと通知を有効にできます（iOS
          16.4 以降）。
        </p>
      )}

      {status === "unconfigured" && (
        <p className="notify-note">
          サーバーに VAPID 鍵が設定されていません。README の「通知の設定」を参照してください。
        </p>
      )}

      {status === "denied" && (
        <p className="notify-note">
          通知がブロックされています。ブラウザ（または端末）の設定でこのサイトの通知を許可してから、ページを再読み込みしてください。
        </p>
      )}

      {status === "off" && (
        <div className="notify-off">
          <p className="notify-note">
            献立の提案（17時ごろ）と記録忘れのお知らせ（21時ごろ）をこの端末に届けます。
          </p>
          <button
            type="button"
            className="btn btn-primary btn-xs shrink-0"
            onClick={enable}
            disabled={pending}
          >
            この端末で通知を受け取る
          </button>
        </div>
      )}

      {status === "on" && (
        <>
          <ul className="notify-options">
            {KIND_OPTIONS.map((opt) => (
              <li key={opt.key}>
                <label className="notify-option">
                  <input
                    type="checkbox"
                    checked={prefs[opt.key]}
                    onChange={() => togglePref(opt.key)}
                    disabled={pending}
                  />
                  <span>
                    <span className="notify-option-label">{opt.label}</span>
                    <span className="notify-option-desc">{opt.description}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="notify-actions">
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={test}
              disabled={pending}
            >
              テスト通知
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={disable}
              disabled={pending}
            >
              この端末で無効にする
            </button>
          </div>
        </>
      )}

      {message && (
        <p className="notify-message" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
