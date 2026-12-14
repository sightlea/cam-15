"use client";

import { premierCards, premierTeams } from "../../lib/epl-2026";
const release = { day: "12/12/2026", version: "1.3" };
import { LinkTo, useCam } from "./context";

// Left to right in the artwork. Use edition-specific IDs so a later transfer
// or a new card of the same player won't change these links.
export const posterPlayers = [624773, 494595, 466052].map(
  (code) => premierCards.find((c) => c.id === "epl-2627-" + code)!,
);

export function PremierPoster({ compact = false }: { compact?: boolean }) {
  const ctx = useCam();
  const Title = compact ? "strong" : "h1";
  return (
    <div
      className={
        "premier-poster " + (compact ? "premier-release" : "premier-hero")
      }
    >
      <div className="poster-art">
        <img
          className="poster-photo"
          width={2022}
          height={778}
          src="/art/epl-2627-opening-2022.webp"
          srcSet="/art/epl-2627-opening-900.webp 900w, /art/epl-2627-opening-2022.webp 2022w"
          sizes={
            compact
              ? "(max-width: 740px) 100vw, 710px"
              : "(max-width: 670px) 155vw, (max-width: 1260px) 94vw, 1180px"
          }
          fetchPriority="high"
          alt={
            compact
              ? "Estêvão, Florian Wirtz và Rayan Cherki dưới ánh đèn sân vận động"
              : ""
          }
        />
        {!compact && (
          <div className="poster-portraits">
            {posterPlayers.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={"Xem thẻ " + c.name + " · EPL 2026/27"}
                onClick={() => ctx.card(c.id)}
              >
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="poster-copy">
        <div className="poster-imprint">
          <img src="/art/premier-mark.svg" alt="" width={30} height={30} />
          {compact ? release.day : "Bộ thẻ mới · Bản " + release.version}
        </div>
        <Title className="poster-title">
          Premier League
          <span>2026/27</span>
        </Title>
        {!compact && (
          <>
            <p>{premierTeams.length} CLB · 15 thẻ Base mỗi đội</p>
            <div className="season-actions">
              <LinkTo p="album" args={{ bo: "epl-2627" }} className="btn">
                Khám phá {premierCards.length} thẻ
              </LinkTo>
              <LinkTo
                p="album"
                args={{ view: "clubs" }}
                className="season-link"
              >
                Kho thẻ CLB
              </LinkTo>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
