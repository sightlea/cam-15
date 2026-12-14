import { get, put, BlobPreconditionFailedError } from "@vercel/blob";

// Use only private storage. A preview must never write to the live world.
export function blobStore(prefix, sdk = { get, put }) {
  return {
    async getWithMetadata(key) {
      const r = await sdk.get(prefix + key, {
        access: "private",
        useCache: false,
      });
      if (!r) return null;
      if (r.statusCode !== 200 || !r.blob.etag)
        throw Error("Unable to read revision");
      return {
        data: await new Response(r.stream).arrayBuffer(),
        etag: r.blob.etag,
      };
    },
    async set(key, bytes, rule) {
      if (!rule.onlyIfNew && !rule.onlyIfMatch)
        throw Error("Revision required");
      const path = prefix + key;
      try {
        const r = await sdk.put(path, Buffer.from(bytes), {
          access: "private",
          contentType: "application/octet-stream",
          addRandomSuffix: false,
          allowOverwrite: !rule.onlyIfNew,
          ...(rule.onlyIfMatch ? { ifMatch: rule.onlyIfMatch } : {}),
        });
        return { modified: true, etag: r.etag };
      } catch (e) {
        if (e instanceof BlobPreconditionFailedError)
          return { modified: false };
        // On simultaneous first requests, re-read the winner instead of replacing it.
        if (rule.onlyIfNew) {
          const winner = await sdk.get(path, {
            access: "private",
            useCache: false,
          });
          if (winner?.statusCode === 200) {
            await winner.stream.cancel();
            return { modified: false };
          }
        }
        throw e;
      }
    },
  };
}
