import { toast as notify } from "react-toastify";

// Toastify checks visible IDs, but repeated clicks can also queue duplicates.
const pending = new Set();

const once =
  (type) =>
  (message, options = {}) => {
    const toastId = options.toastId ?? type + ":" + message;
    if (pending.has(toastId)) return toastId;
    pending.add(toastId);
    return notify[type](message, {
      ...options,
      toastId,
      onClose(reason) {
        pending.delete(toastId);
        options.onClose?.(reason);
      },
    });
  };

export const toast = {
  info: once("info"),
  success: once("success"),
  error: once("error"),
  warn: once("warn"),
};
