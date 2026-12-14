"use client";

import { useState } from "react";
import { Check, Crown, Gift, LockKeyhole, Coins } from "lucide-react";
import { collections, type CollectionKey } from "../../lib/catalog";
import { albumRewards } from "../../lib/album-rewards";
import { useCam } from "./context";

export function AlbumRewards({
  series,
  total,
}: {
  series: CollectionKey;
  total: number;
}) {
  const ctx = useCam(),
    account = ctx.account;
  const goals = albumRewards(series),
    size = collections[series].cards.length;
  const next = goals.find((g) => total < g.target);
  const available = goals.filter(
    (g) => total >= g.target && !account?.claimedAlbums.includes(g.key),
  );
  const [expanded, expand] = useState(false);
  const focus = available[0] ?? next ?? goals[goals.length - 1];
  const start = Math.max(0, Math.min(goals.length - 4, goals.indexOf(focus)));
  const visible =
    goals.length > 8 && !expanded ? goals.slice(start, start + 4) : goals;
  return (
    <section className="album-rewards" aria-label="Mốc quà sưu tập">
      <div className="reward-summary">
        <h2>
          <Gift size={19} />
          Mốc quà sưu tập
        </h2>
        <span aria-live="polite">
          {available.length
            ? available.length + " mốc chờ nhận"
            : next
              ? "Còn " + (next.target - total) + " thẻ đến mốc " + next.target
              : "Đã nhận đủ quà"}
        </span>
      </div>
      <div className={"reward-rail " + (visible.length > 4 ? "long" : "")}>
        {visible.map(({ target, buns, key }) => {
          const done = account?.claimedAlbums.includes(key),
            ready = total >= target && !done;
          const state = done ? "Đã nhận" : ready ? "Nhận quà" : "Chưa đủ thẻ";
          return (
            <button
              key={key}
              type="button"
              className={
                (done
                  ? "redeemed"
                  : ready
                    ? "claimable"
                    : next?.target === target
                      ? "upcoming"
                      : "") + (target === size ? " complete-goal" : "")
              }
              aria-label={
                state + " · " + target + " thẻ · " + buns + " bánh bao"
              }
              disabled={!ready || ctx.busy}
              onClick={() => ctx.act({ action: "claimAlbum", series, target })}
            >
              <span>
                {target === size && <Crown size={14} />}
                {target} thẻ
              </span>
              <b>
                <Coins size={15} />+{buns.toLocaleString("vi-VN")}
              </b>
              <small>
                {done ? (
                  <>
                    <Check size={13} />
                    Đã nhận
                  </>
                ) : ready ? (
                  "Nhận quà"
                ) : (
                  <>
                    <LockKeyhole size={12} />
                    {target === size ? "Đủ bộ" : total + "/" + target}
                  </>
                )}
              </small>
            </button>
          );
        })}
      </div>
      <div className="reward-tail">
        <p>Mỗi mốc nhận bánh bao một lần theo mùa. Thẻ trùng chỉ tính một ô.</p>
        {goals.length > 8 && (
          <button
            className="textlink"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            {expanded ? "Thu gọn" : "Xem cả " + goals.length + " mốc"}
          </button>
        )}
      </div>
    </section>
  );
}
