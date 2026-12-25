import { useMenuDismiss } from "./useMenuDismiss";
import { useLayoutEffect, useRef, useState } from "react";

// Checkbox menus stay open while users pick more than one option.
export function useChoiceMenu() {
  const root = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const [open, setOpen] = useState(false);
  useMenuDismiss(open, setOpen, root, trigger);
  const finish = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };

  useLayoutEffect(() => {
    if (!open) return;
    const menu = panel.current;
    const place = () => {
      const rect = root.current.getBoundingClientRect();
      const shift = Math.min(
        0,
        window.innerWidth - rect.left - menu.offsetWidth - 10,
      );
      menu.style.left = Math.max(10 - rect.left, shift) + "px";
      const below = window.innerHeight - rect.bottom - 16;
      const above = rect.top - 16;
      const flip = below < menu.offsetHeight && above > below;
      menu.style.top = flip ? "auto" : "calc(100% + 5px)";
      menu.style.bottom = flip ? "calc(100% + 5px)" : "auto";
    };
    const observer = new ResizeObserver(place);
    observer.observe(root.current);
    observer.observe(menu);
    place();
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [open]);

  return {
    open,
    finish,
    rootProps: { ref: root },
    triggerProps: {
      ref: trigger,
      "aria-expanded": open,
      onClick: () => setOpen((v) => !v),
    },
    panel,
  };
}
