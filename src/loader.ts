/**
 * Shared helper for loading the Redeyed Sentinel client script exactly once
 * per document. SSR-safe: every access to `document` / `window` is guarded.
 *
 * This intentionally uses the global `document` only inside guards so the file
 * can be imported in a server (Angular Universal) context without throwing.
 */

export const DEFAULT_BASE_URL = 'https://redeyed.com';

/** Marks a script element so we can detect a previous injection. */
const SCRIPT_ATTR = 'data-redeyed-sentinel';

/** Tracks in-flight loads per baseUrl so concurrent components share one load. */
const pending = new Map<string, Promise<void>>();

/**
 * Build the absolute URL to `sentinel.js` for the given base URL.
 * Trailing slashes on the base are normalised away.
 */
export function sentinelScriptUrl(baseUrl: string): string {
  const base = (baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
  return `${base}/sentinel.js`;
}

/**
 * Inject `{baseUrl}/sentinel.js` once into the given document.
 *
 * @param doc     The document to inject into (pass Angular's DOCUMENT token).
 * @param baseUrl The Sentinel host. Defaults to https://redeyed.com.
 * @returns A promise resolving once the script is ready. Resolves immediately
 *          (no-op) when there is no document, e.g. during server rendering.
 */
export function loadSentinelScript(
  doc: Document | null | undefined,
  baseUrl: string = DEFAULT_BASE_URL,
): Promise<void> {
  // Guard against server-side rendering / non-browser environments.
  if (!doc || typeof doc.createElement !== 'function') {
    return Promise.resolve();
  }

  const src = sentinelScriptUrl(baseUrl);

  // Already loaded earlier in this session.
  if (pending.has(src)) {
    return pending.get(src)!;
  }

  // A matching script tag is already in the DOM (e.g. added manually).
  const existing = doc.querySelector(
    `script[${SCRIPT_ATTR}][data-src="${src}"]`,
  ) as HTMLScriptElement | null;
  if (existing) {
    const ready: Promise<void> =
      existing.dataset['loaded'] === 'true'
        ? Promise.resolve()
        : new Promise<void>((resolve, reject) => {
            existing.addEventListener('load', () => resolve(), { once: true });
            existing.addEventListener(
              'error',
              () => reject(new Error(`Failed to load Sentinel script: ${src}`)),
              { once: true },
            );
          });
    pending.set(src, ready);
    return ready;
  }

  const ready = new Promise<void>((resolve, reject) => {
    const script = doc.createElement('script');
    script.src = src;
    script.async = true;
    script.defer = true;
    script.setAttribute(SCRIPT_ATTR, '');
    script.dataset['src'] = src;
    script.addEventListener(
      'load',
      () => {
        script.dataset['loaded'] = 'true';
        resolve();
      },
      { once: true },
    );
    script.addEventListener(
      'error',
      () => {
        // Allow a future retry by clearing the cached promise.
        pending.delete(src);
        reject(new Error(`Failed to load Sentinel script: ${src}`));
      },
      { once: true },
    );
    (doc.head || doc.documentElement).appendChild(script);
  });

  pending.set(src, ready);
  return ready;
}
