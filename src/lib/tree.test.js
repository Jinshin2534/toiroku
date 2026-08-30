import { describe, it, expect } from 'vitest';
import {
  createTree, addChild, removeNode, setLabel, setAudio, clearAudio, setTitle,
  getSubtreeIds, nodeCount, recordedCount, isValidTree,
} from './tree.js';

const T0 = 1000;

function base() {
  return createTree({ id: 't1', rootId: 'r', now: T0 });
}

describe('createTree', () => {
  it('root だけのツリーを作る', () => {
    const t = base();
    expect(t.rootId).toBe('r');
    expect(nodeCount(t)).toBe(1);
    expect(t.nodes.r).toMatchObject({ parentId: null, label: null, audio: null, children: [] });
  });
});

describe('addChild', () => {
  it('ラベル付きで子を追加する', () => {
    const t = addChild(base(), 'r', 'a', 'naze', 2000);
    expect(t.nodes.r.children).toEqual(['a']);
    expect(t.nodes.a).toMatchObject({ parentId: 'r', label: 'naze', audio: null });
    expect(t.updatedAt).toBe(2000);
  });

  it('兄弟は追加順に並ぶ', () => {
    let t = base();
    t = addChild(t, 'r', 'a', 'naze', 2000);
    t = addChild(t, 'r', 'b', 'douyatte', 3000);
    expect(t.nodes.r.children).toEqual(['a', 'b']);
  });

  it('元のツリーを壊さない(イミュータブル)', () => {
    const t = base();
    addChild(t, 'r', 'a', 'naze', 2000);
    expect(t.nodes.r.children).toEqual([]);
  });

  it('未知の親・重複id・未知のラベルは投げる', () => {
    const t = base();
    expect(() => addChild(t, 'x', 'a', 'naze', 0)).toThrow();
    expect(() => addChild(t, 'r', 'r', 'naze', 0)).toThrow();
    expect(() => addChild(t, 'r', 'a', 'nandeyanen', 0)).toThrow();
  });
});

describe('removeNode', () => {
  function deepTree() {
    let t = base();
    t = addChild(t, 'r', 'a', 'naze', 0);
    t = addChild(t, 'a', 'b', 'sorede', 0);
    t = addChild(t, 'a', 'c', 'tatoeba', 0);
    t = addChild(t, 'r', 'd', 'douyatte', 0);
    return t;
  }

  it('部分木ごと削除して removedIds を返す', () => {
    const { tree, removedIds } = removeNode(deepTree(), 'a', 9000);
    expect(removedIds.sort()).toEqual(['a', 'b', 'c']);
    expect(nodeCount(tree)).toBe(2);
    expect(tree.nodes.r.children).toEqual(['d']);
  });

  it('root は削除できない', () => {
    expect(() => removeNode(deepTree(), 'r', 0)).toThrow();
  });

  it('未知のノードは投げる', () => {
    expect(() => removeNode(deepTree(), 'zzz', 0)).toThrow();
  });
});

describe('setLabel', () => {
  it('矢印ラベルを変更できる', () => {
    let t = addChild(base(), 'r', 'a', 'naze', 0);
    t = setLabel(t, 'a', 'tsumari', 100);
    expect(t.nodes.a.label).toBe('tsumari');
  });

  it('root にはラベルを付けられない', () => {
    expect(() => setLabel(base(), 'r', 'naze', 0)).toThrow();
  });
});

describe('audio', () => {
  it('録音メタを付けて recordedCount が増える', () => {
    let t = addChild(base(), 'r', 'a', 'naze', 0);
    expect(recordedCount(t)).toBe(0);
    t = setAudio(t, 'r', { duration: 4.2, recordedAt: 500 }, 500);
    expect(recordedCount(t)).toBe(1);
    expect(t.nodes.r.audio).toEqual({ duration: 4.2, recordedAt: 500 });
  });

  it('clearAudio で録り直し前の状態に戻る', () => {
    let t = setAudio(base(), 'r', { duration: 1, recordedAt: 0 }, 0);
    t = clearAudio(t, 'r', 100);
    expect(t.nodes.r.audio).toBeNull();
  });

  it('duration が数値でない録音は拒否する', () => {
    expect(() => setAudio(base(), 'r', { duration: NaN, recordedAt: 0 }, 0)).toThrow();
  });
});

describe('getSubtreeIds', () => {
  it('自分と子孫すべてを返す', () => {
    let t = base();
    t = addChild(t, 'r', 'a', 'naze', 0);
    t = addChild(t, 'a', 'b', 'naze', 0);
    expect(getSubtreeIds(t, 'r').sort()).toEqual(['a', 'b', 'r']);
    expect(getSubtreeIds(t, 'a').sort()).toEqual(['a', 'b']);
  });
});

describe('setTitle', () => {
  it('タイトルを変更する', () => {
    const t = setTitle(base(), '休日の作戦', 100);
    expect(t.title).toBe('休日の作戦');
  });
});

describe('isValidTree', () => {
  it('作ったツリーは常に valid', () => {
    let t = base();
    t = addChild(t, 'r', 'a', 'naze', 0);
    t = setAudio(t, 'a', { duration: 2, recordedAt: 0 }, 0);
    expect(isValidTree(t)).toBe(true);
    expect(isValidTree(JSON.parse(JSON.stringify(t)))).toBe(true);
  });

  it('壊れたデータを弾く', () => {
    expect(isValidTree(null)).toBe(false);
    expect(isValidTree({})).toBe(false);
    const t = addChild(base(), 'r', 'a', 'naze', 0);
    const broken1 = JSON.parse(JSON.stringify(t));
    broken1.nodes.a.parentId = 'ghost';
    expect(isValidTree(broken1)).toBe(false);
    const broken2 = JSON.parse(JSON.stringify(t));
    delete broken2.nodes.a;
    expect(isValidTree(broken2)).toBe(false);
    const broken3 = JSON.parse(JSON.stringify(t));
    broken3.nodes.a.label = 'unknown-label';
    expect(isValidTree(broken3)).toBe(false);
    const broken4 = JSON.parse(JSON.stringify(t));
    broken4.rootId = 'a';
    expect(isValidTree(broken4)).toBe(false);
  });
});
