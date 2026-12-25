import React, { useRef, useState } from "react";
import { PortalIcon } from "./PortalIcon";
import * as Select from "@radix-ui/react-select";

export function FestivalSelect({
  value,
  onValueChange,
  children,
  placeholder,
  portalRef,
  className = "",
  contentClassName = "",
  ...triggerProps
}) {
  const [open, setOpen] = useState(false);
  // A tap dismissing the modal list can deliver its click to the trigger
  // after the list closes. Only open from a fresh press or keyboard action.
  const pressed = useRef(false);

  return (
    <Select.Root
      value={value}
      onValueChange={onValueChange}
      open={open}
      onOpenChange={setOpen}
    >
      <Select.Trigger
        {...triggerProps}
        onPointerDown={(event) => {
          pressed.current = !open;
          triggerProps.onPointerDown?.(event);
        }}
        onPointerCancel={() => {
          pressed.current = false;
        }}
        onClick={(event) => {
          if (event.detail && !pressed.current) {
            event.preventDefault();
            setOpen(false);
          }
          pressed.current = false;
          triggerProps.onClick?.(event);
        }}
        className={`festival-select ${className}`}
      >
        <Select.Value placeholder={placeholder} />
        <Select.Icon className="festival-select-arrow" aria-hidden="true">
          <PortalIcon name="more" size={16} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal container={portalRef?.current}>
        <Select.Content
          className={`festival-options ${contentClassName}`}
          position="popper"
          align="start"
          sideOffset={5}
          collisionPadding={10}
        >
          <Select.Viewport className="festival-options-viewport">
            {children}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function FestivalOption({ value, children, disabled }) {
  return (
    <Select.Item value={value} disabled={disabled} className="festival-option">
      <Select.ItemText>{children}</Select.ItemText>
      <Select.ItemIndicator
        className="festival-option-check"
        aria-hidden="true"
      >
        <PortalIcon name="check" size={16} />
      </Select.ItemIndicator>
    </Select.Item>
  );
}
