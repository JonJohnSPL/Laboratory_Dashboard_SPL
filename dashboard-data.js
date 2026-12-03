(function () {
  "use strict";

  const LIVE_POLL_MS = 15_000;
  const DIRECTORY_TTL_MS = 15 * 60_000;
  const CATALOG_TTL_MS = 30 * 60_000;
  const MAX_RETRY_MS = 2 * 60_000;

  function createReferenceCache() {
    const entries = new Map();

    return {
      clear: () => entries.clear(),
      get(path, ttl) {
        let entry = entries.get(path);
        if (!entry) {
          entry = { value: undefined, expiresAt: 0, request: null };
          entries.set(path, entry);
        }
        if (entry.request) return entry.request;
        if (Date.now() < entry.expiresAt) return entry.value;

        entry.request = window.appAuth.requestJson(path).then((value) => {
          entry.value = value;
          entry.expiresAt = Date.now() + ttl;
          return value;
        }).finally(() => {
          entry.request = null;
        });
        return entry.request;
      }
    };
  }

  function createAppStateReader(keys) {
    let cache = { snapshot: null, request: null };

    function read(columns, selectedKeys) {
      const filter = selectedKeys.length === 1
        ? `eq.${encodeURIComponent(selectedKeys[0])}`
        : `in.(${selectedKeys.map(encodeURIComponent).join(",")})`;
      return window.appAuth.requestJson(`/rest/v1/app_state?select=${columns}&storage_key=${filter}`);
    }

    async function loadSnapshot(entry) {
      const previous = entry.snapshot;
      const next = new Map(previous);
      let changed = keys;

      if (previous) {
        const revisions = await read("storage_key,updated_at", keys);
        const byKey = new Map(revisions.map((row) => [row.storage_key, row.updated_at]));
        for (const key of keys) {
          if (!byKey.has(key)) next.delete(key);
        }
        changed = keys.filter((key) => byKey.has(key) && byKey.get(key) !== previous.get(key)?.updated_at);
      }

      if (changed.length) {
        const rows = await read("storage_key,updated_at,storage_value", changed);
        for (const key of changed) next.delete(key);
        // Keep the revision returned with the value, since a writer can update it between reads.
        for (const row of rows) next.set(row.storage_key, row);
      }

      entry.snapshot = next;
      return next;
    }

    return {
      clear() { cache = { snapshot: null, request: null }; },
      load() {
        const entry = cache;
        if (!entry.request) {
          entry.request = loadSnapshot(entry).finally(() => { entry.request = null; });
        }
        return entry.request;
      }
    };
  }

  function createRefreshLoop(refresh, onError) {
    let timer = null;
    let running = false;
    let started = false;
    let limitReached = false;
    let retryDelay = LIVE_POLL_MS;

    async function run() {
      clearTimeout(timer);
      if (!started || running || document.hidden || limitReached) return;

      running = true;
      const startTime = Date.now();
      try {
        await refresh();
        retryDelay = LIVE_POLL_MS;
      } catch (error) {
        limitReached = error.status === 402 || error.status === 429;
        retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
        onError(error, limitReached);
      } finally {
        running = false;
        if (!document.hidden && !limitReached) {
          const delay = retryDelay === LIVE_POLL_MS
            ? Math.max(0, LIVE_POLL_MS - (Date.now() - startTime))
            : retryDelay;
          timer = setTimeout(run, delay);
        }
      }
    }

    document.addEventListener("visibilitychange", run);
    window.addEventListener("online", run);

    return {
      start() {
        if (started) return;
        started = true;
        run();
      },
      retry() {
        limitReached = false;
        return run();
      }
    };
  }

  window.dashboardData = { createReferenceCache, createAppStateReader, createRefreshLoop, DIRECTORY_TTL_MS, CATALOG_TTL_MS };
})();
