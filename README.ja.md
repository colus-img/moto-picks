# MotoPicks

[![CI](https://github.com/colus-img/moto-picks/actions/workflows/ci.yml/badge.svg)](https://github.com/colus-img/moto-picks/actions/workflows/ci.yml)

**非公式MotoGP予想ゲームサイトです。MotoGP公式とは無関係です。**

English: [README.md](README.md)

## このサービスについて

MotoGPの各レースの1位〜3位のライダーを予想することを通じて、より深くMotoGPを知り、応援をより楽しもうというコンセプトのWebサイトのソースコードです。
参加者は各グランプリのスプリントと決勝について、レース開始前の締切までに1位〜3位を予想します。ポイントは予想したライダーが実際のレースで獲得したチャンピオンシップ・ポイントをベースに算出し、予想順位と実際の順位が完全一致した場合はボーナスとしてライダーの獲得ポイントの2倍のポイントを獲得できます。ユーザーの獲得ポイントにはいかなる実益もなくギャンブルではありません。あるとするとSNSに投稿して自慢できるくらいでしょうか。

- 締切はスプリントがFP開始前、決勝がスタート直前。サーバー時計が権威です。
- 初期アカウントは匿名で、初回予想時にブラウザ単位で発行されます。アカウントはワンタイムコードで別ブラウザへ移行できます。個人情報は取得しません。
- ユーザー名は公開されますが、ユーザーIDは非公開で本人の戦績画面にのみ表示されます。
- レース中はライブタイミングにその時点での見込み点を表示します。終了は毎分cronが検知し、結果を確定します。
- シーズンリセット機能とSNS投稿機能は未実装。

## ポイント計算

スプリント: 1位から `12 / 9 / 7 / 6 / 5 / 4 / 3 / 2 / 1`
決勝: 1位から `25 / 20 / 16 / 13 / 11 / 10 / 9 / 8 / 7 / 6 / 5 / 4 / 3 / 2 / 1`

予想した順位と実際のフィニッシュ順位が一致した場合、そのライダーのポイントの2倍のポイントを獲得できます。

## 技術スタック

- Cloudflare Workers 上の Hono + slm-neo（SSR HTML）+ htmx
- Cloudflare D1（Drizzle ORM）、KV（キャッシュ・レート制限）
- 暗号化Cookieによる `hono-sessions` の匿名セッション
- Stylusをビルド時に単一CSSへコンパイル
- Vitest（ユニット／統合）、CI上のPlaywright（ブラウザフロー）

## ローカル開発

```bash
npm ci
npm run verify        # typecheck + テスト + ビルド
npm run dev           # Vite開発サーバー
```

Node.js 24 を想定しています。

ローカルDBの準備:

```bash
npm run db:migrate:local
```

## ディレクトリ

| パス | 役割 |
|------|------|
| `src/` | Honoアプリ、ルート、認証、同期、採点、cron |
| `views/` | slm-neoテンプレート（`pages/`、`fragments/`、`layout.slm`） |
| `db/` | DrizzleスキーマとD1クライアント |
| `migrations/` | D1用SQLマイグレーション |
| `tests/e2e/` | Playwrightのブラウザフロー |
| `scripts/` | slm-neo用Viteプラグイン |
| `.github/workflows/ci.yml` | verifyジョブとe2eジョブ |

## デプロイ

`wrangler.toml` の D1/KV ID は `local` のプレースホルダです。デプロイ前に実IDへ置換し、以下のシークレットを設定してください。

- `AUTH_SECRET` — 32文字以上
- `ADMIN_USER_IDS` — カンマ区切りの管理者ユーザーID。未設定なら管理画面は全員拒否
- `TURNSTILE_SECRET_KEY` — 任意。設定した場合のみ検証が有効
- `TURNSTILE_HOSTNAME` / `TURNSTILE_ACTION` — 任意。設定した場合はSiteverifyの応答との一致も検証

静的アセットは Workers の `[assets]` 設定で `dist/` から配信します。デプロイ手順書は非公開で管理しています。

## ライセンス

[MIT](LICENSE)
