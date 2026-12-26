// Collapse simultaneous identical GET requests without caching stale responses.
const inFlightGets = new Map();

export async function apiFetch(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  // A write (including login/logout) separates all subsequent reads.
  if (method !== "GET") inFlightGets.clear();
  const canDedupe =
    method === "GET" &&
    Object.keys(options).every((key) => key === "signal" || key === "method");
  const { signal } = options;
  signal?.throwIfAborted();

  const execute = async (requestSignal) => {
    const isFormData = options.body instanceof FormData;
    const headers = {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    };

    const res = await fetch(path, {
      cache: "no-store",
      ...options,
      signal: requestSignal,
      headers,
      credentials: "include",
    });

    if (options.rawResponse) {
      if (!res.ok) {
        let msg = "Request failed";
        try {
          const data = await res.json();
          msg = data.error || msg;
        } catch {}
        throw new Error(msg);
      }
      return res;
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.code = data.code;
      err.data = data;
      throw err;
    }
    return data;
  };

  if (!canDedupe) {
    try {
      return await execute(signal);
    } finally {
      // Reads that started while a mutation was pending may still see old data.
      if (method !== "GET") inFlightGets.clear();
    }
  }

  let entry = inFlightGets.get(path);
  if (!entry) {
    const controller = new AbortController();
    entry = { controller, readers: 0 };
    entry.promise = execute(controller.signal).finally(() => {
      if (inFlightGets.get(path) === entry) inFlightGets.delete(path);
    });
    inFlightGets.set(path, entry);
  }
  entry.readers++;
  if (!signal) return entry.promise;
  return new Promise((resolve, reject) => {
    const abort = () => {
      reject(signal.reason);
      if (--entry.readers === 0 && inFlightGets.get(path) === entry) {
        inFlightGets.delete(path);
        entry.controller.abort();
      }
    };
    signal.addEventListener("abort", abort, { once: true });
    entry.promise
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}
