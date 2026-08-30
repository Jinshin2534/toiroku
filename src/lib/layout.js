// 部分木の幅を再帰計算して重ならないように置く tidy-tree レイアウト。
// 返り値の座標はキャンバス内ピクセル(左上原点)。
export const DEFAULTS = { nodeW: 148, nodeH: 92, hGap: 28, vGap: 84, pad: 32 };

export function computeLayout(tree, opts = {}) {
  const { nodeW, nodeH, hGap, vGap, pad } = { ...DEFAULTS, ...opts };

  const widths = {};
  const calcWidth = (id) => {
    const n = tree.nodes[id];
    if (n.children.length === 0) {
      widths[id] = nodeW;
      return nodeW;
    }
    let sum = 0;
    n.children.forEach((c, i) => {
      sum += calcWidth(c);
      if (i > 0) sum += hGap;
    });
    widths[id] = Math.max(nodeW, sum);
    return widths[id];
  };
  calcWidth(tree.rootId);

  const nodes = {};
  const place = (id, left, depth) => {
    const n = tree.nodes[id];
    const w = widths[id];
    const x = left + w / 2 - nodeW / 2;
    const y = pad + depth * (nodeH + vGap);
    nodes[id] = { x, y, cx: x + nodeW / 2, cy: y + nodeH / 2 };
    if (n.children.length === 0) return;
    const childrenW = n.children.reduce((s, c, i) => s + widths[c] + (i > 0 ? hGap : 0), 0);
    let childLeft = left + (w - childrenW) / 2;
    for (const c of n.children) {
      place(c, childLeft, depth + 1);
      childLeft += widths[c] + hGap;
    }
  };
  place(tree.rootId, pad, 0);

  const edges = [];
  for (const n of Object.values(tree.nodes)) {
    for (const c of n.children) {
      const p = nodes[n.id];
      const k = nodes[c];
      const x1 = p.x + nodeW / 2;
      const y1 = p.y + nodeH;
      const x2 = k.x + nodeW / 2;
      const y2 = k.y;
      edges.push({
        from: n.id,
        to: c,
        label: tree.nodes[c].label,
        x1, y1, x2, y2,
        mx: (x1 + x2) / 2,
        my: (y1 + y2) / 2,
      });
    }
  }

  let maxY = 0;
  for (const p of Object.values(nodes)) maxY = Math.max(maxY, p.y);
  return {
    nodes,
    edges,
    nodeW,
    nodeH,
    width: widths[tree.rootId] + pad * 2,
    height: maxY + nodeH + pad,
  };
}
