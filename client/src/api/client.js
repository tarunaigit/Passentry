// Collapse simultaneous identical GET requests without caching stale responses.
const inFlightGets = new Map();

export async function apiFetch(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const canDedupe =
    method === "GET" &&
    !options.rawResponse &&
    !options.signal &&
    !options.headers;

  if (canDedupe && inFlightGets.has(path)) {
    return inFlightGets.get(path);
  }

  const execute = async () => {
    const isFormData = options.body instanceof FormData;
    const headers = {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    };

    const res = await fetch(path, {
      ...options,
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

  if (!canDedupe) return execute();

  const promise = execute().finally(() => {
    inFlightGets.delete(path);
  });
  inFlightGets.set(path, promise);
  return promise;
}
