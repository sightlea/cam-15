"use client";
import { useState } from "react";
import {
  nbaCards,
  nbaDate,
  nbaTeams,
  nbaStars,
  nbaSeries,
} from "../../lib/nba-2026";

import { LinkTo, useCam } from "./context";
import { LaLigaPoster } from "./laliga-poster";
import { PremierPoster } from "./premier-poster";

export function Ball({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
    >
      <circle cx="16" cy="16" r="14" />
      <g transform="rotate(24 16 16)">
        <path d="M2 16h28M16 2v28M6.5 5.8Q18 16 6.5 26.2M25.5 5.8Q14 16 25.5 26.2" />
      </g>
    </svg>
  );
}

export function NbaPoster({ compact = false }: { compact?: boolean }) {
  const ctx = useCam(),
    Title = compact ? "strong" : "h1";
  return (
    <div
      className={
        "premier-poster nba-poster " +
        (compact ? "premier-release" : "premier-hero")
      }
    >
      <div className="poster-art">
        <img
          className="poster-photo"
          src="/art/nba-2627-2043.webp"
          width={2043}
          height={770}
          srcSet="/art/nba-2627-960.webp 960w, /art/nba-2627-2043.webp 2043w"
          sizes={
            compact
              ? "(max-width: 740px) 100vw, 710px"
              : "(max-width:670px) 146vw, (max-width:1260px) 94vw, 1180px"
          }
          fetchPriority="high"
          alt={
            compact
              ? "Luka Dončić, Victor Wembanyama và Anthony Edwards dưới ánh đèn nhà thi đấu"
              : ""
          }
        />
        {!compact && (
          <div className="poster-portraits">
            {nbaStars.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={"Xem thẻ " + c.name + " · NBA 2026/27"}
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
          <Ball size={22} />
          {compact ? nbaDate : "Bóng rổ · Bản 1.4"}
        </div>
        <Title className="poster-title">
          NBA <span>2026/27</span>
        </Title>
        {!compact && (
          <>
            <p>
              {nbaTeams.length} đội · {nbaCards.length} thẻ cầu thủ
            </p>
            <div className="season-actions">
              <LinkTo p="album" args={{ bo: nbaSeries }} className="btn">
                Mở album NBA
              </LinkTo>
              <LinkTo p="squad" args={{ mon: "nba" }} className="season-link">
                Xếp đội 5 người
              </LinkTo>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function SeasonBillboard() {
  const [featured, setFeatured] = useState<"laliga" | "nba" | "epl">("laliga");
  return (
    <section aria-label="Mùa thẻ nổi bật" className="season-billboard">
      {featured === "laliga" ? (
        <LaLigaPoster />
      ) : featured === "nba" ? (
        <NbaPoster />
      ) : (
        <PremierPoster />
      )}
      <div className="season-switch" aria-label="Đổi poster mùa thẻ">
        {(
          [
            ["laliga", "La Liga"],
            ["nba", "NBA"],
            ["epl", "EPL"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            className={featured === key ? "selected" : ""}
            aria-pressed={featured === key}
            onClick={() => setFeatured(key)}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
