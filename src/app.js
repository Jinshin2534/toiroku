import './style.css';
import {
  createTree, addChild, removeNode, setLabel, setAudio, clearAudio, setTitle,
  getSubtreeIds, nodeCount, recordedCount,
} from './lib/tree.js';
import { computeLayout } from './lib/layout.js';
import { LABELS, labelById } from './lib/labels.js';
import { formatDuration, formatStamp, defaultTitle } from './lib/format.js';
import { makeWavBytes } from './lib/wav.js';
import {
  loadIndexIds, saveTree, loadTree, deleteTreeRecord,
  putAudio, getAudio, deleteAudios, audioKey,
} from './store.js';
import { startRecording } from './recorder.js';

const $ = (sel) => document.querySelector(sel);
const el = {
  btnList: $('#btnList'),
  btnTitle: $('#btnTitle'),
  btnNew: $('#btnNew'),
  canvasWrap: $('#canvasWrap'),
  canvas: $('#canvas'),
  edges: $('#edges'),
  nodes: $('#nodes'),
  hint: $('#hint'),
  overlayRoot: $('#overlayRoot'),
  toast: $('#toast'),
};

const uid = () => crypto.randomUUID().slice(0, 8);
const now = () => Date.now();

let tree = null;
// idle | { type:'recording', nodeId, startedAt, session, timer } | { type:'playing', nodeId, audio, url }
let mode = { type: 'idle' };

// ---------- 起動 ----------

function boot() {
  const ids = loadIndexIds();
  const trees = ids.map(loadTree).filter(Boolean);
  if (trees.length === 0) {
    tree = createTree({ id: uid(), rootId: uid(), now: now() });
    saveTree(tree);
  } else {
    trees.sort((a, b) => b.updatedAt - a.updatedAt);
    tree = trees[0];
  }
  render();
  centerView();
}

// ルート(=キャンバス中央)が見えるように横スクロールを合わせる
function centerView() {
  el.canvasWrap.scrollLeft = (el.canvas.offsetWidth - el.canvasWrap.clientWidth) / 2;
}

function commit(next) {
  tree = next;
  saveTree(tree);
  render();
}

// ---------- 描画 ----------

function titleOf(t) {
  return t.title || defaultTitle(t.createdAt);
}

function render() {
  el.btnTitle.textContent = titleOf(tree);
  el.hint.hidden = recordedCount(tree) > 0;

  const layout = computeLayout(tree);
  const w = Math.max(layout.width, el.canvasWrap.clientWidth || 0);
  el.canvas.style.width = `${w}px`;
  el.canvas.style.height = `${layout.height + 24}px`;
  const offsetX = (w - layout.width) / 2;

  renderEdges(layout, offsetX);
  renderNodes(layout, offsetX);
}

function renderEdges(layout, offsetX) {
  const ns = 'http://www.w3.org/2000/svg';
  el.edges.setAttribute('width', el.canvas.style.width.replace('px', ''));
  el.edges.setAttribute('height', el.canvas.style.height.replace('px', ''));
  el.edges.innerHTML = '';
  const defs = document.createElementNS(ns, 'defs');
  const marker = document.createElementNS(ns, 'marker');
  marker.setAttribute('id', 'arrow');
  marker.setAttribute('viewBox', '0 0 10 10');
  marker.setAttribute('refX', '8');
  marker.setAttribute('refY', '5');
  marker.setAttribute('markerWidth', '7');
  marker.setAttribute('markerHeight', '7');
  marker.setAttribute('orient', 'auto-start-reverse');
  const tip = document.createElementNS(ns, 'path');
  tip.setAttribute('d', 'M 0 1 L 9 5 L 0 9 z');
  tip.setAttribute('fill', '#b0a58f');
  marker.appendChild(tip);
  defs.appendChild(marker);
  el.edges.appendChild(defs);

  for (const e of layout.edges) {
    const path = document.createElementNS(ns, 'path');
    const x1 = e.x1 + offsetX;
    const x2 = e.x2 + offsetX;
    const bend = Math.min(34, (e.y2 - e.y1) / 2);
    path.setAttribute(
      'd',
      `M ${x1} ${e.y1} C ${x1} ${e.y1 + bend}, ${x2} ${e.y2 - bend}, ${x2} ${e.y2 - 3}`
    );
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#b0a58f');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('marker-end', 'url(#arrow)');
    el.edges.appendChild(path);
  }
}

function renderNodes(layout, offsetX) {
  el.nodes.innerHTML = '';

  // 矢印ラベルのピル
  for (const e of layout.edges) {
    const label = labelById(e.label);
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'edge-label';
    pill.textContent = label ? label.text : '？';
    pill.style.left = `${e.mx + offsetX}px`;
    pill.style.top = `${e.my}px`;
    pill.style.background = label ? label.color : '#999';
    pill.dataset.testid = `edge-${e.to}`;
    pill.addEventListener('click', () => openLabelPicker({ kind: 'edit', nodeId: e.to }));
    el.nodes.appendChild(pill);
  }

  for (const [id, pos] of Object.entries(layout.nodes)) {
    const node = tree.nodes[id];
    const box = document.createElement('div');
    box.className = 'node';
    if (id === tree.rootId) box.classList.add('is-root');
    box.style.left = `${pos.x + offsetX}px`;
    box.style.top = `${pos.y}px`;
    box.style.width = `${layout.nodeW}px`;
    box.style.height = `${layout.nodeH}px`;
    box.dataset.testid = `node-${id}`;

    if (mode.type === 'recording' && mode.nodeId === id) {
      box.classList.add('is-recording');
      box.innerHTML =
        `<span class="big">⏺</span><span class="dur" data-role="rec-time">0:00</span><span class="sub">タップで停止</span>`;
    } else if (node.audio) {
      const playing = mode.type === 'playing' && mode.nodeId === id;
      if (playing) box.classList.add('is-playing');
      box.innerHTML =
        `<span class="big">${playing ? '⏸' : '▶'}</span>` +
        `<span class="dur">${formatDuration(node.audio.duration)}</span>` +
        `<span class="sub">${formatStamp(node.audio.recordedAt)}</span>`;
    } else {
      box.innerHTML = `<span class="big">🎤</span><span class="sub">タップで録音</span>`;
    }

    box.addEventListener('click', () => onNodeTap(id));

    // ＋(子をつなげる)
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'add-btn';
    add.textContent = '＋';
    add.title = '問いをつなげる';
    add.dataset.testid = `add-${id}`;
    add.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openLabelPicker({ kind: 'add', nodeId: id });
    });
    box.appendChild(add);

    // …(メニュー)
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'menu-btn';
    menu.textContent = '…';
    menu.dataset.testid = `menu-${id}`;
    menu.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openNodeMenu(id);
    });
    box.appendChild(menu);

    el.nodes.appendChild(box);
  }
}

// ---------- 録音・再生 ----------

async function onNodeTap(id) {
  if (mode.type === 'recording') {
    if (mode.nodeId === id) await stopRecordingAndSave();
    return; // 別の箱は録音中は触れない
  }
  if (mode.type === 'playing') {
    const wasSame = mode.nodeId === id;
    stopPlayback();
    if (wasSame) return;
  }
  const node = tree.nodes[id];
  if (!node.audio) {
    await beginRecording(id);
  } else {
    await beginPlayback(id);
  }
}

async function beginRecording(id) {
  let session;
  try {
    session = await startRecording();
  } catch (err) {
    console.warn('getUserMedia failed', err);
    toast('マイクを使えませんでした。ブラウザのマイク許可を確認してね');
    return;
  }
  const timer = setInterval(() => {
    const span = el.nodes.querySelector(`[data-testid="node-${id}"] [data-role="rec-time"]`);
    if (span) span.textContent = formatDuration((Date.now() - session.startedAt) / 1000);
  }, 250);
  mode = { type: 'recording', nodeId: id, startedAt: session.startedAt, session, timer };
  render();
}

async function stopRecordingAndSave() {
  const { nodeId, session, timer } = mode;
  clearInterval(timer);
  mode = { type: 'idle' };
  const { blob, duration } = await session.stop();
  if (blob.size === 0) {
    toast('録音できていませんでした');
    render();
    return;
  }
  await putAudio(audioKey(tree.id, nodeId), blob);
  commit(setAudio(tree, nodeId, { duration, recordedAt: now() }, now()));
}

async function beginPlayback(id) {
  const blob = await getAudio(audioKey(tree.id, id));
  if (!blob) {
    toast('音声データが見つかりませんでした');
    return;
  }
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.addEventListener('ended', () => {
    if (mode.type === 'playing' && mode.nodeId === id) {
      stopPlayback();
    }
  });
  try {
    await audio.play();
  } catch (err) {
    console.warn('play failed', err);
    URL.revokeObjectURL(url);
    toast('再生できませんでした');
    return;
  }
  mode = { type: 'playing', nodeId: id, audio, url };
  render();
}

function stopPlayback() {
  if (mode.type !== 'playing') return;
  mode.audio.pause();
  URL.revokeObjectURL(mode.url);
  mode = { type: 'idle' };
  render();
}

function interruptForOverlay() {
  if (mode.type === 'playing') stopPlayback();
}

// ---------- オーバーレイ ----------

function openOverlay(buildSheet) {
  interruptForOverlay();
  el.overlayRoot.innerHTML = '';
  el.overlayRoot.hidden = false;
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  buildSheet(sheet);
  el.overlayRoot.appendChild(sheet);
  el.overlayRoot.onclick = (ev) => {
    if (ev.target === el.overlayRoot) closeOverlay();
  };
}

function closeOverlay() {
  el.overlayRoot.hidden = true;
  el.overlayRoot.innerHTML = '';
}

function addCancel(sheet, text = 'やめる') {
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'sheet-cancel';
  cancel.textContent = text;
  cancel.addEventListener('click', closeOverlay);
  sheet.appendChild(cancel);
}

// ラベル選択(追加 or 変更)
function openLabelPicker({ kind, nodeId }) {
  openOverlay((sheet) => {
    const h = document.createElement('h2');
    h.textContent = kind === 'add' ? 'どんな問いでつなげる？' : '矢印の問いを変える';
    sheet.appendChild(h);
    const grid = document.createElement('div');
    grid.className = 'label-grid';
    const current = kind === 'edit' ? tree.nodes[nodeId]?.label : null;
    for (const label of LABELS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'label-choice';
      if (label.id === current) b.classList.add('is-current');
      b.textContent = label.text;
      b.style.background = label.color;
      b.dataset.testid = `label-${label.id}`;
      b.addEventListener('click', () => {
        closeOverlay();
        if (kind === 'add') {
          commit(addChild(tree, nodeId, uid(), label.id, now()));
        } else {
          commit(setLabel(tree, nodeId, label.id, now()));
        }
      });
      grid.appendChild(b);
    }
    sheet.appendChild(grid);
    addCancel(sheet);
  });
}

// 箱のメニュー(録り直し / 削除)
function openNodeMenu(nodeId) {
  const node = tree.nodes[nodeId];
  openOverlay((sheet) => {
    const h = document.createElement('h2');
    h.textContent = 'この箱';
    sheet.appendChild(h);
    const actions = document.createElement('div');
    actions.className = 'sheet-actions';

    if (node.audio) {
      const re = document.createElement('button');
      re.type = 'button';
      re.className = 'sheet-btn';
      re.textContent = '録り直す(いまの録音を消す)';
      re.addEventListener('click', async () => {
        closeOverlay();
        await deleteAudios([audioKey(tree.id, nodeId)]);
        commit(clearAudio(tree, nodeId, now()));
        toast('消しました。箱をタップして録音してね');
      });
      actions.appendChild(re);
    }

    if (nodeId !== tree.rootId) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'sheet-btn is-danger';
      const count = getSubtreeIds(tree, nodeId).length;
      del.textContent = count > 1 ? `この箱と下の${count - 1}個を削除` : 'この箱を削除';
      del.addEventListener('click', () => {
        closeOverlay();
        confirmDeleteNode(nodeId);
      });
      actions.appendChild(del);
    }

    if (actions.children.length === 0) {
      const p = document.createElement('p');
      p.className = 'sheet-note';
      p.textContent = 'はじまりの箱は削除できません。録音するとここに「録り直す」が出ます。';
      sheet.appendChild(p);
    }
    sheet.appendChild(actions);
    addCancel(sheet, '閉じる');
  });
}

function confirmDeleteNode(nodeId) {
  const ids = getSubtreeIds(tree, nodeId);
  openOverlay((sheet) => {
    const h = document.createElement('h2');
    h.textContent = ids.length > 1 ? `箱${ids.length}個(録音ごと)を削除する？` : 'この箱を削除する？';
    sheet.appendChild(h);
    const actions = document.createElement('div');
    actions.className = 'sheet-actions';
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.className = 'sheet-btn is-danger';
    yes.textContent = '削除する';
    yes.dataset.testid = 'confirm-delete';
    yes.addEventListener('click', async () => {
      closeOverlay();
      const { tree: next, removedIds } = removeNode(tree, nodeId, now());
      await deleteAudios(removedIds.map((nid) => audioKey(tree.id, nid)));
      commit(next);
    });
    actions.appendChild(yes);
    sheet.appendChild(actions);
    addCancel(sheet);
  });
}

// タイトル変更
function openRename() {
  openOverlay((sheet) => {
    const h = document.createElement('h2');
    h.textContent = 'ツリーの名前';
    sheet.appendChild(h);
    const input = document.createElement('input');
    input.className = 'rename-input';
    input.value = tree.title;
    input.placeholder = titleOf(tree);
    input.maxLength = 40;
    sheet.appendChild(input);
    const actions = document.createElement('div');
    actions.className = 'sheet-actions';
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'sheet-btn is-primary';
    ok.textContent = '決定';
    ok.addEventListener('click', () => {
      closeOverlay();
      commit(setTitle(tree, input.value.trim(), now()));
    });
    actions.appendChild(ok);
    sheet.appendChild(actions);
    addCancel(sheet);
    setTimeout(() => input.focus(), 50);
  });
}

// ツリー一覧
function openTreeList() {
  const trees = loadIndexIds().map(loadTree).filter(Boolean)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  openOverlay((sheet) => {
    const h = document.createElement('h2');
    h.textContent = 'ツリー一覧';
    sheet.appendChild(h);
    for (const t of trees) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'tree-row';
      if (t.id === tree.id) row.classList.add('is-current');
      row.dataset.testid = `tree-${t.id}`;

      const main = document.createElement('span');
      main.className = 'tr-main';
      const title = document.createElement('span');
      title.className = 'tr-title';
      title.textContent = titleOf(t);
      const meta = document.createElement('span');
      meta.className = 'tr-meta';
      meta.textContent = `${formatStamp(t.updatedAt)} ・ 箱${nodeCount(t)} ・ 録音${recordedCount(t)}`;
      main.append(title, meta);
      row.appendChild(main);

      const del = document.createElement('span');
      del.className = 'tr-del';
      del.textContent = '✕';
      del.title = 'このツリーを削除';
      del.addEventListener('click', (ev) => {
        ev.stopPropagation();
        confirmDeleteTree(t);
      });
      row.appendChild(del);

      row.addEventListener('click', () => {
        closeOverlay();
        if (t.id !== tree.id) {
          tree = t;
          render();
          centerView();
        }
      });
      sheet.appendChild(row);
    }
    addCancel(sheet, '閉じる');
  });
}

function confirmDeleteTree(t) {
  openOverlay((sheet) => {
    const h = document.createElement('h2');
    h.textContent = `「${titleOf(t)}」を録音ごと削除する？`;
    sheet.appendChild(h);
    const actions = document.createElement('div');
    actions.className = 'sheet-actions';
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.className = 'sheet-btn is-danger';
    yes.textContent = '削除する';
    yes.addEventListener('click', async () => {
      closeOverlay();
      await deleteAudios(Object.keys(t.nodes).map((nid) => audioKey(t.id, nid)));
      deleteTreeRecord(t.id);
      if (t.id === tree.id) {
        boot(); // 残りの最新ツリーを開く(無ければ新規)
      } else {
        openTreeList();
      }
    });
    actions.appendChild(yes);
    sheet.appendChild(actions);
    addCancel(sheet);
  });
}

function newTree() {
  tree = createTree({ id: uid(), rootId: uid(), now: now() });
  saveTree(tree);
  render();
  centerView();
  toast('新しいツリー。まずは箱をタップして録音');
}

// ---------- toast ----------

let toastTimer = null;
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 2600);
}

// ---------- 配線 ----------

el.btnList.addEventListener('click', openTreeList);
el.btnNew.addEventListener('click', newTree);
el.btnTitle.addEventListener('click', openRename);
window.addEventListener('resize', render);

boot();

// ---------- ヘッドレス検証用 ----------

window.__app = {
  getTree: () => tree,
  getMode: () => mode.type,
  getLayout: () => computeLayout(tree),
  addChild(parentId, labelId) {
    const childId = uid();
    commit(addChild(tree, parentId, childId, labelId, now()));
    return childId;
  },
  setLabel(nodeId, labelId) {
    commit(setLabel(tree, nodeId, labelId, now()));
  },
  async removeNode(nodeId) {
    const { tree: next, removedIds } = removeNode(tree, nodeId, now());
    await deleteAudios(removedIds.map((nid) => audioKey(tree.id, nid)));
    commit(next);
    return removedIds;
  },
  // マイク無し環境用: サイン波WAVを本物の保存経路(IndexedDB)に通す
  async recordFake(nodeId, seconds = 1) {
    const bytes = makeWavBytes({ seconds });
    await putAudio(audioKey(tree.id, nodeId), new Blob([bytes], { type: 'audio/wav' }));
    commit(setAudio(tree, nodeId, { duration: seconds, recordedAt: now() }, now()));
  },
  async play(nodeId) {
    await beginPlayback(nodeId);
  },
  stopPlayback,
  newTree,
  listTreeIds: loadIndexIds,
};
