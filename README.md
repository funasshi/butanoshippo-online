# ぶたのしっぽ オンライン 🐷

友だちとオンラインで遊べるトランプゲーム「ぶたのしっぽ」。
Next.js 16 と Socket.IO で作っています。ゲームの状態はサーバーのメモリにだけ置き、DB は使いません。

## ルール

- 52枚を裏向きにして、うずまき状（ぶたのしっぽ）に並べます。
- 自分の番になったら1枚めくって、中央の場に出します。
- 場のいちばん上のカードと**同じマーク**なら「ブヒッ！」。**自分が出した1枚を場に残して**、それ以外の場のカードをすべて引き取ります。
- ローカルルール「**マーク or 数字**」を選ぶと、同じ数字でも引き取りになります。
- 引き取ったカードは手札になります。**手札があるうちは、必ず手札から出します。**
- 手札は自分にも見えない裏向きです。自分の番が来るたびにシャッフルされるので、並び順からも中身はわかりません。
- しっぽがなくなるか、全員が100手を終えたら終了です（手札が回り続けてゲームが終わらないのを防ぐため）。手札がいちばん少ない人が勝ち、いちばん多い人は「今日のぶた」です。

ロビーで設定できるもの：
- 引き取りの条件（マーク／マーク or 数字）
- 持ち時間（なし／10秒／20秒／30秒）
- CPU の追加

## 開発

```bash
npm install
npm run dev          # http://localhost:3000（Next.js と Socket.IO が同じポートで動く。サーバー側 src/game・src/server を変えたら再起動）
npm test             # ゲームロジックのユニットテスト
npx tsx scripts/smoke.ts http://localhost:3000   # 通信を通して1ゲーム最後まで自動プレイ
```

## 構成

| パス | 役割 |
|---|---|
| `server.ts` | カスタムサーバー。Next.js と Socket.IO を1つの HTTP サーバーで動かす |
| `src/game/` | ルールとゲームロジック（純粋関数）、共有の型 |
| `src/server/rooms.ts` | 部屋の管理、手番タイマー、CPU、配信。状態はすべてメモリ上 |
| `src/components/` | 画面（ロビー、テーブル、結果、SVG のカードとぶた） |
| `src/lib/sound.ts` | 効果音。Web Audio で合成しているので音声ファイルは不要 |

- 裏向きのカードの中身はサーバーにしかありません。クライアントには位置だけを送ります。
- 手札の中身は本人にも送りません（ID だけ）。ID はシャッフルのたびに振り直します。
- 再接続は localStorage のトークンで同じ席に戻ります。切断中のプレイヤーの手番は、数秒後に自動で進みます。
- 誰もいなくなってから15分たった部屋は、自動で削除されます。

## デプロイ（GitHub Actions → Cloud Run）

`main` に push すると、[.github/workflows/deploy.yml](.github/workflows/deploy.yml) が次の順に実行します。

1. テスト・型チェック・lint
2. GitHub のランナー上で Docker イメージをビルドし、Artifact Registry（`asia-northeast1-docker.pkg.dev/dokugaku-no-mori-stg/butanoshippo/app`）へ push
3. Cloud Run のサービス `butanoshippo-online`（GCP プロジェクト `dokugaku-no-mori-stg`、東京リージョン）にデプロイ

Actions タブの「Run workflow」から手動で実行することもできます。

GCP へのログインには Workload Identity 連携を使っています。キー（JSON）は発行していません。

| リソース | 内容 |
|---|---|
| WIF プロバイダー `github/butanoshippo` | `funasshi/butanoshippo-online` の `main` ブランチからだけログインを許可 |
| `butanoshippo-deployer` | デプロイ用。持っている権限は、Cloud Run の更新（run.developer）、専用リポジトリへの push、実行用アカウントの指定だけ |
| `butanoshippo-runtime` | アプリの実行用。権限は何も持たない |
| Artifact Registry `butanoshippo` | 直近5件を残し、それより古い7日超のイメージを自動で削除 |
| 予算アラート | ラベル `app=butanoshippo` の費用が月500円の50%・90%・100%に達したらメール |

Cloud Run の主な設定：

| 設定 | 理由 |
|---|---|
| `--min-instances 0` | 誰も遊んでいないときはインスタンス0台、料金0円 |
| `--max-instances 1` | 状態をメモリに持つので、全員を同じ1台に集める |
| `--timeout 3600` | WebSocket の最大接続時間（60分）。切れても自動で再接続する |
| `--session-affinity` | ポーリング通信にフォールバックしたときも、同じインスタンスにつなぐ |

### 注意点（DB なし構成のトレードオフ）

- **再デプロイすると、進行中の部屋は消えます。** 遊んでいる人がいない時間にデプロイしてください。
- 誰もいない状態から最初にアクセスすると、起動に数秒かかります（コールドスタート）。
- 1台で同時に数百人程度までは問題なく動く想定です。それ以上の規模にする場合は、Redis アダプタなどで複数台に分ける必要があります。
