import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../api/client";

export function useApi(
  path,
  { delay = 0, ...options } = {},
  dependencies = [],
) {
  const [state, setState] = useState({
    data: null,
    loading: Boolean(path),
    error: null,
  });
  const [revision, setRevision] = useState(0);
  const refetch = useCallback(() => setRevision((current) => current + 1), []);
  const settings = JSON.stringify(options);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setState((previous) => ({ ...previous, loading: true, error: null }));
    const timer = setTimeout(async () => {
      try {
        const data = await apiFetch(path, {
          ...JSON.parse(settings),
          signal: controller.signal,
        });
        if (!controller.signal.aborted)
          setState({ data, dataPath: path, loading: false, error: null });
      } catch (error) {
        if (!controller.signal.aborted)
          setState({ data: null, loading: false, error });
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [path, settings, delay, revision, ...dependencies]);
  return { ...state, refetch };
}
