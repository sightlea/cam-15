import type { DB } from "./launch";
import { cards } from "./catalog";
import { goods } from "./goods";

// Accept a bounded, re-encoded square JPEG. Never store a device's original file.
export function decodePhoto(raw: unknown): Uint8Array | null {
  const prefix = "data:image/jpeg;base64,";
  if (typeof raw !== "string" || !raw.startsWith(prefix) || raw.length > 200024)
    return null;
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(raw.slice(prefix.length)), (x) =>
      x.charCodeAt(0),
    );
  } catch {
    return null;
  }
  const n = bytes.length;
  if (
    n > 150000 ||
    n < 128 ||
    bytes[0] !== 255 ||
    bytes[1] !== 216 ||
    bytes[n - 2] !== 255 ||
    bytes[n - 1] !== 217
  )
    return null;
  let offset = 2,
    ok = false;
  while (offset + 4 < n && bytes[offset] === 255) {
    const marker = bytes[offset + 1],
      size = bytes[offset + 2] * 256 + bytes[offset + 3];
    if (size < 2 || offset + 2 + size > n) return null;
    if (marker === 0xda) return ok ? bytes : null;
    if (marker === 0xc0 || marker === 0xc2) {
      if (
        ok ||
        size < 8 ||
        bytes[offset + 5] * 256 + bytes[offset + 6] !== 360 ||
        bytes[offset + 7] * 256 + bytes[offset + 8] !== 360
      )
        return null;
      ok = true;
    } else if (![0xe0, 0xdb, 0xc4, 0xdd, 0xe2, 0xee].includes(marker))
      return null;
    offset += size + 2;
  }
  return null;
}
export async function saveAvatar(
  db: DB,
  uid: string,
  b: Record<string, unknown>,
) {
  const frame = b.frame;
  if (typeof frame !== "string") return false;
  if (frame) {
    if (
      !cards.some((c) => c.id === frame) &&
      !goods.some((g) => g.slot === "frame" && g.id === frame)
    )
      return false;
    if (
      !(await db
        .prepare("SELECT 1 FROM cam_items WHERE player=? AND item=?")
        .bind(uid, frame)
        .first())
    )
      return false;
  }
  const changes = [
    frame
      ? db
          .prepare(
            "INSERT INTO cam_equipped(player,slot,item) VALUES(?,'frame',?) ON CONFLICT(player,slot) DO UPDATE SET item=excluded.item",
          )
          .bind(uid, frame)
      : db
          .prepare("DELETE FROM cam_equipped WHERE player=? AND slot='frame'")
          .bind(uid),
  ];
  if (b.photo === null)
    changes.push(
      db.prepare("DELETE FROM cam_avatars WHERE player=?").bind(uid),
    );
  else if (b.photo !== undefined) {
    const photo = decodePhoto(b.photo);
    if (!photo) return false;
    changes.push(
      db
        .prepare(
          "INSERT INTO cam_avatars(player,version,photo) VALUES(?,?,?) ON CONFLICT(player) DO UPDATE SET version=excluded.version,photo=excluded.photo",
        )
        .bind(uid, crypto.randomUUID(), photo),
    );
  }
  await db.batch(changes);
  return true;
}
export async function loadPhoto(
  db: DB,
  viewer: string | null,
  id: string,
  version: string,
) {
  return db
    .prepare(
      `SELECT a.photo FROM cam_avatars a JOIN cam_members m ON a.player=m.player
    WHERE m.public_id=?1 AND a.version=?2 AND (m.visible=1 OR m.player=?3 OR
      (EXISTS(SELECT 1 FROM cam_chat_profiles p WHERE p.player=m.player AND p.show_photo=1)
      AND EXISTS(SELECT 1 FROM cam_chat_messages c WHERE c.player=m.player AND c.removed=0)))`,
    )
    .bind(id, version, viewer)
    .first<{ photo: ArrayBuffer | number[] }>();
}
