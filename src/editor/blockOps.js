import { Fragment } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";

// A "block" here is what gets a handle: every top-level node, except that a
// list is handled item by item, nested items included.

const isList = (node) => ["bulletList", "orderedList", "taskList"].includes(node?.type.name);
export const isItem = (node) => ["listItem", "taskItem"].includes(node.type.name);

const cache = new WeakMap();

// All blocks in document order, as { pos, node }.
export function listBlocks(doc) {
  if (cache.has(doc)) return cache.get(doc);
  const blocks = [];
  function visit(node, pos) {
    if (!isList(node)) return void blocks.push({ pos, node });
    node.forEach((item, offset) => {
      const itemPos = pos + 1 + offset;
      blocks.push({ pos: itemPos, node: item });
      item.forEach((child, childOffset) => {
        if (isList(child)) visit(child, itemPos + 1 + childOffset);
      });
    });
  }
  doc.forEach(visit);
  cache.set(doc, blocks);
  return blocks;
}

export function listTopLevel(doc) {
  const blocks = [];
  doc.forEach((node, pos) => blocks.push({ pos, node }));
  return blocks;
}

// Position of the block that holds the start of the selection.
export function blockPosAt({ $from }) {
  if ($from.depth === 0) return $from.pos;
  let depth = 1;
  while (isList($from.node(depth)) && $from.depth > depth) {
    depth += 1;
    if ($from.depth > depth && isList($from.node(depth + 1))) depth += 1;
    else break;
  }
  return $from.before(depth);
}

// Neighbouring lists of one kind are a single list in markdown.
function joinLists(tr, pos) {
  const { nodeBefore, nodeAfter } = tr.doc.resolve(pos);
  if (isList(nodeBefore) && nodeBefore.type === nodeAfter?.type) tr.join(pos);
}

const mapFrom = (tr, step, pos) => tr.mapping.slice(step).map(pos);

// The block, or the lists around it when it is their only item.
function removableRange(doc, pos) {
  let $pos = doc.resolve(pos);
  let to = pos + $pos.nodeAfter.nodeSize;
  while ($pos.depth > 0 && $pos.parent.childCount === 1) {
    to = $pos.after();
    $pos = doc.resolve($pos.before());
  }
  return { from: $pos.pos, to };
}

export function deleteBlock(tr, pos) {
  const { from, to } = removableRange(tr.doc, pos);
  if (from === 0 && to === tr.doc.content.size) {
    tr.replaceWith(from, to, tr.doc.type.schema.nodes.paragraph.create());
  } else {
    tr.delete(from, to);
    joinLists(tr, from);
  }
  return tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(from, tr.doc.content.size))));
}

export function duplicateBlock(tr, pos) {
  const node = tr.doc.nodeAt(pos);
  const copyPos = pos + node.nodeSize;
  tr.insert(copyPos, node);
  return tr.setSelection(TextSelection.near(tr.doc.resolve(copyPos + 1)));
}

// Moves a block to `target`, a position between two blocks. Returns false when
// that is where it already is.
export function moveBlock(tr, pos, target) {
  const { from, to } = removableRange(tr.doc, pos);
  if (target >= from && target <= to) return false;
  const { taskList, taskItem, listItem } = tr.doc.type.schema.nodes;
  const node = tr.doc.nodeAt(pos);
  const sourceList = tr.doc.resolve(pos).parent;
  const cursor = tr.selection.from - pos;
  const cursorOffset = cursor > 0 && cursor < node.nodeSize ? cursor : 1;

  let step = tr.mapping.maps.length;
  tr.delete(from, to);
  joinLists(tr, from);
  const at = mapFrom(tr, step, target);

  let moved = node;
  let inner = at;
  if (isItem(node)) {
    const { parent } = tr.doc.resolve(at);
    if (isList(parent)) {
      const type = parent.type === taskList ? taskItem : listItem;
      if (type !== node.type) moved = type.create(null, node.content);
    } else {
      moved = sourceList.type.create({ ...sourceList.attrs, start: 1 }, node);
      inner += 1;
    }
  }
  tr.insert(at, moved);
  step = tr.mapping.maps.length;
  joinLists(tr, at + moved.nodeSize);
  joinLists(tr, at);
  inner = mapFrom(tr, step, inner);
  tr.setSelection(TextSelection.near(tr.doc.resolve(inner + cursorOffset)));
  return true;
}

// Where moving one step up (-1) or down (1) leads, or null at the edge.
export function neighbourTarget(doc, pos, direction) {
  const isUp = direction < 0;
  const besides = ($edge) => {
    const node = isUp ? $edge.nodeBefore : $edge.nodeAfter;
    return node ? $edge.pos + direction * node.nodeSize : null;
  };
  const $pos = doc.resolve(pos);
  const edge = isUp ? pos : pos + $pos.nodeAfter.nodeSize;
  const sibling = besides(doc.resolve(edge));
  if (sibling !== null || $pos.depth === 0) return sibling;
  // First or last in its list: leave the list, or the item the list is in.
  if ($pos.depth === 1) return besides(doc.resolve(isUp ? $pos.before() : $pos.after()));
  return isUp ? $pos.before($pos.depth - 1) : $pos.after($pos.depth - 1);
}

// Takes an item out of its list, so that it can become another kind of block.
export function extractItem(tr, pos) {
  const $pos = tr.doc.resolve(pos);
  const list = $pos.parent;
  const item = $pos.nodeAfter;
  const index = $pos.index();
  const items = [];
  list.forEach((node) => items.push(node));
  const part = (nodes) => (nodes.length ? [list.copy(Fragment.from(nodes))] : []);
  const before = part(items.slice(0, index));
  const cursorOffset = Math.min(
    Math.max(tr.selection.from - pos - 2, 0),
    item.firstChild.content.size
  );
  const start = $pos.before() + (before[0]?.nodeSize ?? 0);
  tr.replaceWith($pos.before(), $pos.after(), [
    ...before,
    ...item.children,
    ...part(items.slice(index + 1)),
  ]);
  joinLists(tr, start + item.content.size);
  return tr.setSelection(TextSelection.create(tr.doc, start + 1 + cursorOffset));
}
