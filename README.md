# 献立記録

2人の献立（自炊・外食）を記録・統計する Web アプリです。

## 機能

- 今日の献立記録（昼・夕）
- 月間カレンダー表示
- 記録一覧・検索
- 統計グラフ
- 献立サジェスト
- 料理・お店候補の管理

## ローカル開発

```bash
npm install
npm run db:init
npm run dev
```

ブラウザで http://localhost:3000 を開きます。

Windows の場合は `setup.bat` → `start.bat` でも起動できます。

## Vercel へのデプロイ

Vercel のサーバーレス環境ではローカル SQLite ファイルが使えないため、**Turso**（クラウド SQLite）を利用します。

### 1. GitHub にプッシュ

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<ユーザー名>/kenkon-kanri.git
git push -u origin main
```

### 2. Turso データベースを作成

1. [Turso](https://turso.tech/) でアカウント作成
2. ダッシュボードで新しいデータベースを作成
3. **Database URL** と **Auth Token** を控える

CLI を使う場合:

```bash
# Turso CLI インストール後
turso db create kenkon-kanri
turso db show kenkon-kanri --url
turso db tokens create kenkon-kanri
```

### 3. Vercel でプロジェクトをインポート

1. [Vercel](https://vercel.com/) にログイン
2. **Add New Project** → GitHub リポジトリを選択
3. **Environment Variables** に以下を追加:

| 名前 | 値 |
|------|-----|
| `TURSO_DATABASE_URL` | `libsql://...` |
| `TURSO_AUTH_TOKEN` | Turso のトークン |

4. **Deploy** をクリック

初回アクセス時に DB テーブルが自動作成されます。

### 4. ローカルで Turso を使う（任意）

`.env.local` を作成:

```
TURSO_DATABASE_URL=libsql://...
TURSO_AUTH_TOKEN=...
```

未設定の場合は `data/meals.db` にローカル保存されます。

### 5. ローカルデータを本番へ移行

PC で使っていた `data/meals.db` の内容を Vercel（Turso）へ取り込む手順:

1. Vercel → **Settings → Environment Variables** から  
   `TURSO_DATABASE_URL` と `TURSO_AUTH_TOKEN` をコピー
2. プロジェクト直下に `.env.local` を作成:

```
TURSO_DATABASE_URL=libsql://...
TURSO_AUTH_TOKEN=...
```

3. 移行スクリプトを実行:

```bash
npm run db:migrate-turso
```

ローカルの members / 候補 / 記録 / 設定が Turso に上書きコピーされます。  
完了後、デプロイ済みアプリを再読み込みしてください。

## 通知の設定（Web プッシュ）

献立の提案（毎日 17 時ごろ）と記録忘れリマインダー（毎日 21 時ごろ）をスマホ・PC に届けます。

### 1. VAPID 鍵を生成

```bash
npm run push:keys
```

表示された Public Key / Private Key を控えます（一度決めたら変えないでください。変えると登録済み端末に届かなくなります）。

### 2. Vercel の環境変数に追加

| 名前 | 値 |
|------|-----|
| `VAPID_PUBLIC_KEY` | Public Key |
| `VAPID_PRIVATE_KEY` | Private Key |
| `VAPID_SUBJECT` | `mailto:自分のメールアドレス` |
| `CRON_SECRET` | 16文字以上のランダム文字列（Cron の認証用） |

追加後に再デプロイします。送信時刻は `vercel.json` の `crons` で決まります（UTC 表記。`0 8 * * *` = 日本時間 17 時）。Vercel の無料プランでは指定時刻から最大 1 時間ほど遅れることがあります。

### 3. 端末ごとに有効化

アプリの **設定 → 通知** で「この端末で通知を受け取る」を押し、通知を許可します。「テスト通知」で届くか確認できます。

- **iPhone / iPad**: Safari の共有ボタン →「ホーム画面に追加」で追加したアプリから開いて有効にしてください（iOS 16.4 以降）。
- 通知は端末ごとの登録です。2 人それぞれのスマホで有効にしてください。

### ローカルで試す

`.env.local` に `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` を追加して `npm run dev` し、設定画面から有効化します。送信は次の URL を開くと手動で実行できます（開発時は `CRON_SECRET` 不要）。

- http://localhost:3000/api/cron/notify?type=suggest
- http://localhost:3000/api/cron/notify?type=reminder

## 技術スタック

- Next.js 15 (App Router)
- React 19
- Tailwind CSS 4
- Turso / libSQL（本番）・SQLite ファイル（ローカル）
- Recharts

## ライセンス

Private
