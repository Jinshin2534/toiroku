import { describe, it, expect } from 'vitest';
import { createTree, addChild } from './tree.js';
import { computeLayout, DEFAULTS } from './layout.js';

function base() {
  return createTree({ id: 't', rootId: 'r', now: 0 });
}

// 同じ深さのノード同士が横に重なっていないか
function assertNoOverlap(layout) {
  const byY = new Map();
  for (const [id, p] of Object.entries(layout.nodes)) {
    if (!byY.has(p.y)) byY.set(p.y, []);
    byY.get(p.y).push({ id, ...p });
  }
  for (const row of byY.values()) {
    row.sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) {
      expect(row[i].x).toBeGreaterThanOrEqual(row[i - 1].x + layout.nodeW);
    }
  }
}

describe('computeLayout', () => {
  it('1ノードは中央に置かれ、サイズが箱+余白になる', () => {
    const l = computeLayout(base());
    const { nodeW, nodeH, pad } = DEFAULTS;
    expect(l.nodes.r).toMatchObject({ x: pad, y: pad });
    expect(l.width).toBe(nodeW + pad * 2);
    expect(l.height).toBe(nodeH + pad * 2);
    expect(l.edges).toEqual([]);
  });

  it('子2つは親の下に左右対称に並ぶ', () => {
    let t = base();
    t = addChild(t, 'r', 'a', 'naze', 0);
    t = addChild(t, 'r', 'b', 'douyatte', 0);
    const l = computeLayout(t);
    expect(l.nodes.a.y).toBe(l.nodes.b.y);
    expect(l.nodes.a.y).toBeGreaterThan(l.nodes.r.y);
    // 親の中心 = 子2つの中心の平均
    expect(l.nodes.r.cx).toBeCloseTo((l.nodes.a.cx + l.nodes.b.cx) / 2);
    assertNoOverlap(l);
  });

  it('辺はノード数-1本で、子側にラベルが乗る', () => {
    let t = base();
    t = addChild(t, 'r', 'a', 'naze', 0);
    t = addChild(t, 'a', 'b', 'sorede', 0);
    const l = computeLayout(t);
    expect(l.edges).toHaveLength(2);
    const eab = l.edges.find((e) => e.to === 'b');
    expect(eab.label).toBe('sorede');
    expect(eab.from).toBe('a');
    // 辺は親の下端から子の上端へ
    expect(eab.y1).toBe(l.nodes.a.y + l.nodeH);
    expect(eab.y2).toBe(l.nodes.b.y);
    expect(eab.my).toBeGreaterThan(eab.y1);
    expect(eab.my).toBeLessThan(eab.y2);
  });

  it('深い木・偏った木でも同じ深さで重ならない', () => {
    let t = base();
    // r の下に a(孫3つ) と b(孫なし) と c(孫2つ)
    t = addChild(t, 'r', 'a', 'naze', 0);
    t = addChild(t, 'r', 'b', 'douyatte', 0);
    t = addChild(t, 'r', 'c', 'sorede', 0);
    for (const g of ['a1', 'a2', 'a3']) t = addChild(t, 'a', g, 'tatoeba', 0);
    for (const g of ['c1', 'c2']) t = addChild(t, 'c', g, 'tsumari', 0);
    t = addChild(t, 'a2', 'x', 'hokaniwa', 0);
    const l = computeLayout(t);
    assertNoOverlap(l);
    // 全ノードがキャンバスに収まる
    for (const p of Object.values(l.nodes)) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + l.nodeW).toBeLessThanOrEqual(l.width);
      expect(p.y + l.nodeH).toBeLessThanOrEqual(l.height);
    }
  });

  it('一本道の木は幅が変わらず深さだけ伸びる', () => {
    let t = base();
    t = addChild(t, 'r', 'a', 'naze', 0);
    t = addChild(t, 'a', 'b', 'naze', 0);
    t = addChild(t, 'b', 'c', 'naze', 0);
    const l = computeLayout(t);
    const { nodeW, nodeH, vGap, pad } = DEFAULTS;
    expect(l.width).toBe(nodeW + pad * 2);
    expect(l.height).toBe(pad * 2 + nodeH * 4 + vGap * 3);
    expect(new Set(Object.values(l.nodes).map((p) => p.x)).size).toBe(1);
  });

  it('オプションで箱サイズを変えられる', () => {
    const l = computeLayout(base(), { nodeW: 100, nodeH: 50, pad: 10 });
    expect(l.width).toBe(120);
    expect(l.height).toBe(70);
  });
});
