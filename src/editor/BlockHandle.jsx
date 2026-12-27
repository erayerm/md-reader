import { useEffect, useRef, useState } from "react";
import { GripVertical, Plus } from "lucide-react";
import { isItem, listBlocks, listTopLevel, moveBlock } from "./blockOps.js";

const SIZE = 24;
const DRAG_THRESHOLD = 4;
const SCROLL_EDGE = 48;

// Index of the last block that starts above `y`. Blocks start in document
// order, so only a few have to be measured.
function indexAt(view, blocks, y) {
  let low = 0;
  let high = blocks.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (rectOf(view, blocks[middle]).top <= y) low = middle;
    else high = middle - 1;
  }
  return low;
}

const rectOf = (view, { pos }) => view.nodeDOM(pos).getBoundingClientRect();

// Middle of the first line, which the handle is aligned with.
function firstLineMiddle(view, { pos, node }) {
  const text = isItem(node) ? node.firstChild : node;
  if (text.isTextblock) {
    const { top, bottom } = view.coordsAtPos(pos + (text === node ? 1 : 2));
    return (top + bottom) / 2;
  }
  const { top, height } = rectOf(view, { pos });
  return top + Math.min(height, 40) / 2;
}

// Where a block dropped at `y` goes, and the line that shows it.
function findDrop(view, dragged, y) {
  const { doc } = view.state;
  const blocks = isItem(dragged.node) ? listBlocks(doc) : listTopLevel(doc);
  const index = indexAt(view, blocks, y);
  const block = blocks[index];
  const next = blocks[index + 1];
  const rect = rectOf(view, block);
  const end = block.pos + block.node.nodeSize;
  const hasNested = next && next.pos < end;
  const bottom = hasNested ? rectOf(view, next).top : rect.bottom;
  if (y < (rect.top + bottom) / 2) return { target: block.pos, line: rect.top - 2, rect };
  if (hasNested) return { target: next.pos, line: bottom - 2, rect: rectOf(view, next) };
  return { target: end, line: rect.bottom, rect };
}

// The "+" and grip at the left of the block under the mouse. Dragging uses
// pointer events: the desktop shell takes over HTML drag and drop for files.
export default function BlockHandle({ editor, scrollerRef, openPos, onAdd, onOpenMenu }) {
  const [hovered, setHovered] = useState(null);
  const [drag, setDrag] = useState(null);
  const layerRef = useRef(null);
  const ghostRef = useRef(null);
  const dragRef = useRef(null);
  const { view } = editor;

  useEffect(() => {
    const scroller = scrollerRef.current;
    let mouseY = null;
    function locate() {
      if (mouseY === null || dragRef.current) return;
      const block = listBlocks(view.state.doc)[indexAt(view, listBlocks(view.state.doc), mouseY)];
      const layer = layerRef.current.getBoundingClientRect();
      const { left } = isItem(block.node)
        ? view.nodeDOM(block.pos).parentElement.getBoundingClientRect()
        : rectOf(view, block);
      setHovered({
        ...block,
        top: firstLineMiddle(view, block) - SIZE / 2 - layer.top,
        left: left - layer.left - 2 * SIZE - 4,
      });
    }
    const onMove = (e) => {
      mouseY = e.clientY;
      locate();
    };
    const onLeave = () => {
      mouseY = null;
      if (!dragRef.current) setHovered(null);
    };
    // Typing hides the handle until the mouse moves again.
    const onUpdate = () => {
      mouseY = null;
      setHovered(null);
    };
    scroller.addEventListener("mousemove", onMove);
    scroller.addEventListener("mouseleave", onLeave);
    scroller.addEventListener("scroll", locate);
    editor.on("update", onUpdate);
    return () => {
      scroller.removeEventListener("mousemove", onMove);
      scroller.removeEventListener("mouseleave", onLeave);
      scroller.removeEventListener("scroll", locate);
      editor.off("update", onUpdate);
    };
  }, [editor, view, scrollerRef]);

  function onPointerDown(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const startY = e.clientY;
    const block = hovered;
    const { doc } = view.state;
    const grip = e.currentTarget;
    const state = { x: e.clientX, y: e.clientY, drop: null, frame: 0, isMoving: false };
    dragRef.current = state;

    function step() {
      const scroller = scrollerRef.current;
      const { top, bottom } = scroller.getBoundingClientRect();
      if (state.y < top + SCROLL_EDGE) scroller.scrollTop -= 12;
      else if (state.y > bottom - SCROLL_EDGE) scroller.scrollTop += 12;
      const layer = layerRef.current.getBoundingClientRect();
      const source = rectOf(view, block);
      state.drop = findDrop(view, block, state.y);
      setDrag({
        x: state.x,
        y: state.y,
        source: {
          top: source.top - layer.top,
          left: source.left - layer.left,
          width: source.width,
          height: source.height,
        },
        line: {
          top: state.drop.line - layer.top,
          left: state.drop.rect.left - layer.left,
          width: state.drop.rect.width,
        },
      });
      state.frame = requestAnimationFrame(step);
    }

    function onMove(event) {
      state.x = event.clientX;
      state.y = event.clientY;
      if (state.isMoving || Math.abs(state.y - startY) < DRAG_THRESHOLD) return;
      state.isMoving = true;
      const dom = view.nodeDOM(block.pos);
      let ghost = dom.cloneNode(true);
      if (isItem(block.node)) {
        const list = dom.parentElement.cloneNode(false);
        list.append(ghost);
        ghost = list;
      }
      ghostRef.current.replaceChildren(ghost);
      step();
    }

    function finish(isDropped) {
      cancelAnimationFrame(state.frame);
      grip.removeEventListener("pointermove", onMove);
      grip.removeEventListener("pointerup", onUp);
      grip.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKeyDown, true);
      dragRef.current = null;
      setDrag(null);
      if (isDropped && state.drop && view.state.doc === doc) {
        const { tr } = view.state;
        if (moveBlock(tr, block.pos, state.drop.target)) view.dispatch(tr);
        view.focus();
      }
    }
    const onCancel = () => finish(false);
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      state.isMoving = true;
      finish(false);
    };
    function onUp() {
      finish(state.isMoving);
      if (state.isMoving) return;
      const { left, bottom } = grip.getBoundingClientRect();
      onOpenMenu(block.pos, { x: left, y: bottom + 4 });
    }
    grip.addEventListener("pointermove", onMove);
    grip.addEventListener("pointerup", onUp);
    grip.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKeyDown, true);
  }

  // Highlights the block whose menu is open.
  let open = null;
  if (openPos !== null && layerRef.current) {
    const layer = layerRef.current.getBoundingClientRect();
    const rect = rectOf(view, { pos: openPos });
    open = {
      top: rect.top - layer.top - 2,
      left: rect.left - layer.left - 4,
      width: rect.width + 8,
      height: rect.height + 4,
    };
  }

  const button =
    "flex h-6 w-6 items-center justify-center rounded text-[#9b9b9b] transition-colors hover:bg-[#2f2f2f] hover:text-[#e6e6e6]";

  return (
    <div ref={layerRef} className="pointer-events-none absolute inset-0 z-10">
      {open && <div className="absolute rounded bg-[#2383e2]/20" style={open} />}
      {hovered && (
        <div
          className="pointer-events-auto absolute flex"
          style={{ top: hovered.top, left: hovered.left }}
        >
          <button
            type="button"
            tabIndex={-1}
            title="Add a block below"
            aria-label="Add a block below"
            className={button}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onAdd(hovered.pos)}
          >
            <Plus size={18} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            title="Drag to move, click for options (Ctrl+/)"
            aria-label="Move or change this block"
            aria-haspopup="menu"
            className={`${button} touch-none`}
            style={{ cursor: drag ? "grabbing" : "grab" }}
            onPointerDown={onPointerDown}
          >
            <GripVertical size={18} />
          </button>
        </div>
      )}
      {drag && (
        <>
          <div className="absolute bg-[#191919]/60" style={drag.source} />
          <div className="absolute h-[3px] rounded bg-[#2383e2]" style={drag.line} />
        </>
      )}
      <div
        ref={ghostRef}
        aria-hidden="true"
        className="ProseMirror prose prose-invert !fixed max-h-40 overflow-hidden opacity-60 [&>*]:my-0"
        style={
          drag
            ? { left: drag.x + 12, top: drag.y - 12, width: drag.source.width }
            : { display: "none" }
        }
      />
    </div>
  );
}
