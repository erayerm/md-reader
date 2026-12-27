import { useEffect, useRef } from "react";
import { MENU_CLASS, MenuLabel, MenuRow } from "./Menu.jsx";

const MAX_HEIGHT = 340;

// The focus stays in the text: keyboard navigation lives in the editor's
// handleKeyDown, this only shows the list and handles the mouse.
export default function SlashMenu({ title, items, focused, line, onFocus, onSelect }) {
  const focusedRef = useRef(null);
  useEffect(() => {
    focusedRef.current?.scrollIntoView({ block: "nearest" });
  }, [focused]);

  const opensUp = line.bottom + MAX_HEIGHT > window.innerHeight && line.top > MAX_HEIGHT;
  const position = opensUp
    ? { bottom: window.innerHeight - line.top + 6 }
    : { top: line.bottom + 6 };

  return (
    <div
      role="listbox"
      aria-label={title}
      className={`${MENU_CLASS} w-64`}
      style={{ ...position, left: line.left, maxHeight: MAX_HEIGHT }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <MenuLabel>{title}</MenuLabel>
      {items.map((item, i) => (
        <button
          key={item.label}
          ref={i === focused ? focusedRef : null}
          type="button"
          role="option"
          aria-selected={i === focused}
          onMouseMove={() => onFocus(i)}
          onClick={() => onSelect(item)}
          className={`flex w-full items-center gap-3 rounded px-2 py-1.5 text-left text-sm text-[#e6e6e6] ${
            i === focused ? "bg-[#3a3a3a]" : ""
          }`}
        >
          <MenuRow {...item} />
        </button>
      ))}
    </div>
  );
}
