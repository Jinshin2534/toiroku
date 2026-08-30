import { labelById } from './labels.js';

function makeNode(id, parentId, label) {
  return { id, parentId, label, audio: null, children: [] };
}

export function createTree({ id, rootId, now }) {
  return {
    id,
    title: '',
    createdAt: now,
    updatedAt: now,
    rootId,
    nodes: { [rootId]: makeNode(rootId, null, null) },
  };
}

export function addChild(tree, parentId, childId, label, now) {
  if (!tree.nodes[parentId]) throw new Error(`unknown parent: ${parentId}`);
  if (tree.nodes[childId]) throw new Error(`duplicate id: ${childId}`);
  if (!labelById(label)) throw new Error(`unknown label: ${label}`);
  const nodes = { ...tree.nodes };
  nodes[parentId] = { ...nodes[parentId], children: [...nodes[parentId].children, childId] };
  nodes[childId] = makeNode(childId, parentId, label);
  return { ...tree, nodes, updatedAt: now };
}

export function getSubtreeIds(tree, nodeId) {
  const out = [];
  const walk = (id) => {
    const n = tree.nodes[id];
    if (!n) return;
    out.push(id);
    for (const c of n.children) walk(c);
  };
  walk(nodeId);
  return out;
}

export function removeNode(tree, nodeId, now) {
  if (nodeId === tree.rootId) throw new Error('root node cannot be removed');
  const node = tree.nodes[nodeId];
  if (!node) throw new Error(`unknown node: ${nodeId}`);
  const removedIds = getSubtreeIds(tree, nodeId);
  const nodes = { ...tree.nodes };
  for (const id of removedIds) delete nodes[id];
  const parent = nodes[node.parentId];
  nodes[node.parentId] = { ...parent, children: parent.children.filter((c) => c !== nodeId) };
  return { tree: { ...tree, nodes, updatedAt: now }, removedIds };
}

export function setLabel(tree, nodeId, label, now) {
  const node = tree.nodes[nodeId];
  if (!node) throw new Error(`unknown node: ${nodeId}`);
  if (nodeId === tree.rootId) throw new Error('root node has no label');
  if (!labelById(label)) throw new Error(`unknown label: ${label}`);
  const nodes = { ...tree.nodes, [nodeId]: { ...node, label } };
  return { ...tree, nodes, updatedAt: now };
}

export function setAudio(tree, nodeId, audio, now) {
  const node = tree.nodes[nodeId];
  if (!node) throw new Error(`unknown node: ${nodeId}`);
  if (!audio || !Number.isFinite(audio.duration) || audio.duration < 0) {
    throw new Error('audio needs a finite duration');
  }
  const nodes = {
    ...tree.nodes,
    [nodeId]: { ...node, audio: { duration: audio.duration, recordedAt: audio.recordedAt } },
  };
  return { ...tree, nodes, updatedAt: now };
}

export function clearAudio(tree, nodeId, now) {
  const node = tree.nodes[nodeId];
  if (!node) throw new Error(`unknown node: ${nodeId}`);
  const nodes = { ...tree.nodes, [nodeId]: { ...node, audio: null } };
  return { ...tree, nodes, updatedAt: now };
}

export function setTitle(tree, title, now) {
  return { ...tree, title: String(title), updatedAt: now };
}

export function nodeCount(tree) {
  return Object.keys(tree.nodes).length;
}

export function recordedCount(tree) {
  return Object.values(tree.nodes).filter((n) => n.audio).length;
}

// localStorage から読んだ JSON の検疫。壊れていたら false。
export function isValidTree(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (typeof obj.id !== 'string' || typeof obj.rootId !== 'string') return false;
  if (!obj.nodes || typeof obj.nodes !== 'object') return false;
  const root = obj.nodes[obj.rootId];
  if (!root || root.parentId !== null) return false;
  for (const [id, n] of Object.entries(obj.nodes)) {
    if (!n || n.id !== id || !Array.isArray(n.children)) return false;
    if (id !== obj.rootId) {
      const parent = obj.nodes[n.parentId];
      if (!parent || !parent.children.includes(id)) return false;
      if (!labelById(n.label)) return false;
    }
    for (const c of n.children) {
      if (!obj.nodes[c] || obj.nodes[c].parentId !== id) return false;
    }
    if (n.audio !== null && !Number.isFinite(n.audio?.duration)) return false;
  }
  // root から全ノードに到達できるか
  const reach = new Set();
  const walk = (id) => {
    if (reach.has(id)) return;
    reach.add(id);
    for (const c of obj.nodes[id].children) walk(c);
  };
  walk(obj.rootId);
  return reach.size === Object.keys(obj.nodes).length;
}
