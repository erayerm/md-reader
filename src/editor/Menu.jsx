import { useEffect, useLayoutEffect, useRef } from "react";

export const MENU_CLASS =
  "fixed z-50 overflow-y-auto rounded-lg border border-[#3a3a3a] bg-[#252525] p-1 shadow-xl";

export const MenuLabel = ({ children }) => (
  <div className="px-2 pt-2 pb-1 text-xs font-medium text-[#9b9b9b]">{children}</div>
);

export function MenuRow({ Icon, label, hint }) {
  return (
    <>
      <Icon size={16} className="shrink-0 text-[#a0a0a0]" />
      <span className="grow">{label}</span>
      {hint && <span className="text-xs text-[#9b9b9b]">{hint}</span>}
    </>
  );
}

// A menu that takes the focus. `sections` is a list of { label, items }, an
// item is { label, hint, Icon, run }.
export default function Menu({ label, at, sections, onClose }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const menu = ref.current;
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(at.x, window.innerWidth - width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(at.y, window.innerHeight - height - 8))}px`;
    menu.querySelector("button").focus({ preventScroll: true });
  }, [at]);

  useEffect(() => {
    const onPointerDown = (e) => {
      // The button that opened the menu closes it with its own click.
      if (!ref.current.contains(e.target) && !e.target.closest('[aria-expanded="true"]')) onClose();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [onClose]);

  function onKeyDown(e) {
    const buttons = [...ref.current.querySelectorAll("button")];
    const index = buttons.indexOf(document.activeElement);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: -1 }[e.key];
    if (e.key === "Escape" || e.key === "Tab") onClose(true);
    else if (next !== undefined) buttons.at(next % buttons.length).focus();
    else return;
    e.preventDefault();
  }

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`${MENU_CLASS} max-h-[calc(100vh-16px)] w-60`}
    >
      {sections.map((section) => (
        <div key={section.label} role="group" aria-label={section.label}>
          <MenuLabel>{section.label}</MenuLabel>
          {section.items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onMouseMove={(e) => e.currentTarget.focus()}
              onClick={() => {
                onClose();
                item.run();
              }}
              className="flex w-full items-center gap-3 rounded px-2 py-1.5 text-left text-sm text-[#e6e6e6] outline-none focus:bg-[#3a3a3a]"
            >
              <MenuRow {...item} />
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
