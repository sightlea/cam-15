"use client";

import type { Card } from "../../lib/catalog";
import { laligaCards, laligaTeams } from "../../lib/laliga-2026";
import { LinkTo, useCam } from "./context";

const release = { day: "15/12/2026", version: "1.6" };

export const laligaPosterPlayers = [260101, 260201, 260301]
  .map((code) => laligaCards.find((c) => c.id === "laliga-2627-" + code))
  .filter((c): c is Card => !!c);

export function LaLigaPoster({ compact = false }: { compact?: boolean }) {
  const ctx = useCam();
  const Title = compact ? "strong" : "h1";
  return (
    <div
      className={
        "premier-poster laliga-poster " +
        (compact ? "premier-release" : "premier-hero")
      }
    >
      <div className="poster-art">
        <img
          className="poster-photo"
          width={2022}
          height={778}
          src="/art/laliga-2627-opening-2022.webp"
          srcSet="/art/laliga-2627-opening-900.webp 900w, /art/laliga-2627-opening-2022.webp 2022w"
          sizes={
            compact
              ? "(max-width: 740px) 100vw, 710px"
              : "(max-width: 670px) 155vw, (max-width: 1260px) 94vw, 1180px"
          }
          fetchPriority="high"
          alt={
            compact
              ? "Kylian Mbappé, Lamine Yamal và Julián Álvarez dưới ánh đèn sân vận động"
              : ""
          }
        />
        {!compact && (
          <div className="poster-portraits">
            {laligaPosterPlayers.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={"Xem thẻ " + c.name + " · La Liga 2026/27"}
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
          <img src="/art/laliga-mark.svg" alt="" width={30} height={30} />
          {compact ? release.day : "Bộ thẻ mới · Bản " + release.version}
        </div>
        <Title className="poster-title">
          La Liga
          <span>2026/27</span>
        </Title>
        {!compact && (
          <>
            <p>{laligaTeams.length} CLB · 15 thẻ Base mỗi đội</p>
            <div className="season-actions">
              <LinkTo p="album" args={{ bo: "laliga-2627" }} className="btn">
                Khám phá {laligaCards.length} thẻ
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
