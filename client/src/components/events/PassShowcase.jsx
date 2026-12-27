import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { hasOpenPasses } from "../../utils/festivalDays";
import { DEFAULT_POSTER } from "./EventPoster";
import { PortalIcon } from "../ui/PortalIcon";
import "./HeroCollage.css";

export function featuredEvent(events) {
  const available = events.filter((e) => hasOpenPasses(e));
  return (
    available.find((e) => e.category === "Proshow") ||
    available.find((e) => e.featured) ||
    available[0] ||
    events[0]
  );
}

// Pick 3 diverse events for the hero bento mosaic:
// Primary highlight + Valorant (Gaming) + Battle of the Bands (Cultural).
function pickCollageEvents(events, highlight) {
  const isExcluded = (ev) =>
    /code\s*sprint|fashion\s*show|runway|box\s*cricket|bgmi|football/i.test(
      ev?.title || "",
    );
  const isBattleOfBands = (ev) => /battle of (the )?bands|bands/i.test(ev?.title || "");
  const isValorant = (ev) => /valorant/i.test(ev?.title || "");

  const open = events.filter((e) => hasOpenPasses(e));
  const findPreferred = (predicate) =>
    open.find(predicate) || events.find(predicate);

  const chosen = [];
  const usedIds = new Set();
  const usedCategories = new Set();
  const push = (ev) => {
    if (!ev || usedIds.has(ev._id)) return;
    chosen.push(ev);
    usedIds.add(ev._id);
    if (ev.category) usedCategories.add(ev.category);
  };

  if (highlight && !isExcluded(highlight)) push(highlight);
  push(findPreferred(isValorant));
  push(findPreferred(isBattleOfBands));

  const fallbackPool = (
    open.length >= 3 ? open : [...open, ...events.filter((e) => !open.includes(e))]
  ).filter((e) => !isExcluded(e));

  for (const ev of fallbackPool) {
    if (chosen.length >= 3) break;
    if (ev.category && !usedCategories.has(ev.category)) push(ev);
  }
  for (const ev of fallbackPool) {
    if (chosen.length >= 3) break;
    push(ev);
  }
  for (const ev of events) {
    if (chosen.length >= 3) break;
    push(ev);
  }
  return chosen;
}

const posterMap = {
  "/posters/code-sprint.svg": "/posters/code-sprint.jpg",
  "/posters/open-mic.svg": "/posters/open-mic.jpg",
  "/posters/design-jam.svg": "/posters/design-jam.jpg",
  "/posters/campus-quiz.svg": "/posters/campus-quiz.jpg",
  "/posters/coastline-live.svg": "/posters/coastline-live.jpg",
  "/posters/bot-lab.svg": "/posters/bot-lab.jpg",
  "/posters/photo-walk.svg": "/posters/photo-walk.jpg",
};

function resolveImage(event) {
  const { posterUrl, category, title = "" } = event;
  if (posterMap[posterUrl]) return posterMap[posterUrl];
  if (posterUrl && posterUrl !== DEFAULT_POSTER) return posterUrl;
  if (/quiz|trivia/i.test(title)) return "/posters/campus-quiz.jpg";
  if (/photo|camera/i.test(title)) return "/posters/photo-walk.jpg";
  if (/robot|bot lab|line follower/i.test(title)) return "/posters/bot-lab.jpg";
  if (/design|ux jam/i.test(title)) return "/posters/design-jam.jpg";
  if (/open mic|acoustic/i.test(title)) return "/posters/open-mic.jpg";
  if (/code|coding|hackathon/i.test(title)) return "/posters/code-sprint.jpg";
  if (category === "Tech") return "/posters/hackathon.jpg";
  if (category === "Workshops") return "/posters/workshop.jpg";
  if (category === "Proshow") return "/posters/coastline-live.jpg";
  return DEFAULT_POSTER;
}

const objectPositionMap = {
  "battle-of-bands.jpg": "42% 48%",
  "bgmi-squad.jpg": "42% 45%",
  "box-cricket.jpg": "56% 32%",
  "codesprint.jpg": "44% 50%",
  "code-sprint.jpg": "44% 50%",
  "dance-battle.jpg": "50% 42%",
  "ea-sports-fc.jpg": "50% 62%",
  "football-5aside.jpg": "46% 36%",
  "generative-ai-workshop.jpg": "48% 50%",
  "neon-nights-dj.jpg": "50% 48%",
  "robowars.jpg": "50% 46%",
  "runway-fashion.jpg": "48% 52%",
  "standup-comedy.jpg": "68% 18%",
  "unplugged-concert.jpg": "45% 58%",
  "valorant-5v5.jpg": "52% 40%",
  "web-dev-workshop.jpg": "49% 54%",
};

function resolveObjectPosition(event) {
  const src = resolveImage(event);
  for (const [file, pos] of Object.entries(objectPositionMap)) {
    if (src.includes(file)) return pos;
  }
  return "center 22%";
}

export function PassShowcase({ events = [], highlight = featuredEvent(events) }) {
  const picks = useMemo(() => pickCollageEvents(events, highlight), [events, highlight]);

  const minPrice = useMemo(() => {
    const paidPrices = events
      .filter((e) => hasOpenPasses(e) && Number(e.price) > 0)
      .map((e) => Number(e.price));
    return paidPrices.length ? Math.min(...paidPrices) : 0;
  }, [events]);

  if (!picks.length) return null;

  const [primary, ...secondary] = picks;

  return (
    <div className="hero-collage" aria-label="Featured campus fest events">
      {/* Original asymmetric 2-column bento mosaic */}
      <div className="hero-bento">
        <Link
          to={`/events/${primary._id}`}
          className="hero-tile hero-tile-primary"
        >
          <img
            src={resolveImage(primary)}
            alt={primary.title}
            loading="eager"
            fetchpriority="high"
            decoding="async"
            style={{ objectPosition: resolveObjectPosition(primary) }}
            onError={(e) => {
              if (!e.currentTarget.src.endsWith(DEFAULT_POSTER)) {
                e.currentTarget.src = DEFAULT_POSTER;
              }
            }}
          />
          <div className="hero-tile-scrim">
            {primary.category && (
              <span className="hero-tile-cat">{primary.category}</span>
            )}
            <h3 className="hero-tile-title">{primary.title}</h3>
            {primary.venue && (
              <span className="hero-tile-venue">{primary.venue}</span>
            )}
          </div>
        </Link>

        <div className="hero-bento-side">
          {secondary.map((ev) => (
            <Link
              key={ev._id}
              to={`/events/${ev._id}`}
              className="hero-tile hero-tile-secondary"
            >
              <img
                src={resolveImage(ev)}
                alt={ev.title}
                loading="eager"
                decoding="async"
                style={{ objectPosition: resolveObjectPosition(ev) }}
                onError={(e) => {
                  if (!e.currentTarget.src.endsWith(DEFAULT_POSTER)) {
                    e.currentTarget.src = DEFAULT_POSTER;
                  }
                }}
              />
              <div className="hero-tile-scrim">
                {ev.category && (
                  <span className="hero-tile-cat">{ev.category}</span>
                )}
                <h3 className="hero-tile-title">{ev.title}</h3>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Floating chips on desktop; clean non-overlapping 2-col row on mobile */}
      <div className="hero-chips" aria-hidden="true">
        <div className="hero-chip hero-chip-price">
          <span className="hero-chip-icon">
            <PortalIcon name="ticket" size={17} />
          </span>
          <span className="hero-chip-text">
            <strong>
              {minPrice > 0
                ? `Passes from ₹${minPrice.toLocaleString("en-IN")}`
                : "Free entry passes"}
            </strong>
            <small>Student-only pricing</small>
          </span>
        </div>

        <div className="hero-chip hero-chip-qr">
          <span className="hero-chip-icon">
            <span className="material-symbols-outlined" style={{ fontSize: 19 }}>
              qr_code_2
            </span>
            <i className="hero-chip-dot" />
          </span>
          <span className="hero-chip-text">
            <strong>Instant QR entry</strong>
            <small>Zero queues · Gate verified</small>
          </span>
        </div>
      </div>
    </div>
  );
}
