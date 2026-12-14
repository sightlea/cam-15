// Offline tests use synthetic profiles and an in-memory object store.
export function storeDouble() {
  let data = null,
    revision = 0;
  return {
    async getWithMetadata() {
      return data ? { data: data.slice(0), etag: String(revision) } : null;
    },
    async set(_name, bytes, rule) {
      if (
        rule.onlyIfNew ? data !== null : rule.onlyIfMatch !== String(revision)
      )
        return { modified: false };
      data = bytes.slice(0);
      revision++;
      return { modified: true, etag: String(revision) };
    },
  };
}
export function fixture() {
  return { store: storeDouble(), founder: "" };
}
