import { useEffect, useState } from "react";

/**
 * Fetches JSON data from a URL with abort signal support.
 * Automatically skips fetching if URL is empty.
 *
 * @template T - The expected type of the JSON data
 * @param {string} url - The URL to fetch from (empty string to skip fetching)
 * @returns {{ data: T | null; error: boolean }} Object containing the fetched data and error state
 */
export function useJsonData<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    setData(null);
    setError(false);
    // if the url is cleared, just reset and do nothing
    if (!url) return;

    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(url, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Request failed (${response.status})`);
        }

        const data: T = await response.json();
        if (!controller.signal.aborted) {
          setData(data);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error(`Could not load ${url}:`, error);
          setError(true);
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [url]);

  return { data, error };
}
