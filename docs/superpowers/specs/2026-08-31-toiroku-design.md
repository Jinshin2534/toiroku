# 問い録 (toiroku) 設計メモ — 2026-08-31

## なにを作るか

声で思考を掘り下げるツリー型ボイスメモ。

- めちゃめちゃシンプルな「箱」が1つある。箱をタップすると録音できる(もう一度タップで停止)。
- 箱の下の「＋」で子の箱をつなげられる。つなげるとき、矢印につけるラベル
  (**なぜ？ / どうやって？ / それで？ / たとえば？ / つまり？ / ほかには？**)を選ぶ。
- 子の箱にもまた録音できて、さらにつなげられる。ツリーが育つ。
- 矢印のラベルは後からタップで変更できる。
- 録音済みの箱はタップで再生。
- ツリーは複数持てる(一覧から切替・新規・削除)。すべて端末内に自動保存。

## スタック

- Vite + 素のJS、port **5680**(5660は hakadori 使用済みのため)
- 純粋ロジック `src/lib`(Vitest)、UI配線は `src/app.js`
- 録音: MediaRecorder(`audio/webm;codecs=opus`、非対応なら `audio/mp4` にフォールバック)
- 保存: ツリー構造 = localStorage、音声blob = IndexedDB(key = `treeId:nodeId`)

## データモデル

```js
tree = {
  id, title, createdAt, updatedAt, rootId,
  nodes: {
    [id]: { id, parentId, label, audio: { duration, recordedAt } | null, children: [id] }
  }
}
```

- root の label は常に null(矢印を持たないので)。root は削除不可。
- 削除は部分木ごと(子孫もまとめて消え、IndexedDB のblobも消す)。

## src/lib(すべて純粋関数・Vitest対象)

- `tree.js` — createTree / addChild / removeNode(部分木) / setLabel / setAudio / clearAudio /
  getSubtreeIds / nodeCount / recordedCount / isValidTree(壊れたJSONの検疫)
- `layout.js` — computeLayout(tree, opts): 部分木幅を再帰計算する tidy-tree。
  各ノードの (x, y)、辺の始点・終点・ラベル位置、全体の width/height を返す。
  兄弟・いとこ同士が重ならないことをテストで保証。
- `labels.js` — ラベル6種(id / 表示文字 / 色)
- `format.js` — formatDuration("0:07") / formatStamp / defaultTitle
- `wav.js` — makeWavBytes(秒, 周波数): 16bit PCM サイン波のWAVを生成。
  ヘッドレス検証用の「偽録音」の素。RIFFヘッダをテストで検証。

## UI

- ヘッダ: 「一覧」 / タイトル(タップで改名) / 「＋新規」
- キャンバス: overflow:auto の中に layout どおりに箱(HTML div)+ SVG曲線矢印 + ラベルピル
- 箱の状態: 空(🎤 タップで録音) → 録音中(赤く点滅+経過時間) → 録音済み(▶ + 長さ)
- 箱の右上「…」→ 録り直し / 削除(root以外) のメニュー
- 確認・ラベル選択・一覧はすべて自前のオーバーレイ(window.confirm 不使用)

## ヘッドレス検証用の口

`window.__app` に getTree / addChild / setLabel / removeNode /
recordFake(nodeId, seconds)(wav.jsの偽録音をIndexedDBに保存して audio をセット)を公開。
マイクなしでツリー操作〜再生データの経路まで検証できる。

## 正直な制約

- 録音はブラウザのマイク許可が必要。拒否されたらその旨をトーストで表示(偽の成功にしない)。
- 保存は端末内のみ(サーバなし)。ブラウザのデータ消去で消える。
