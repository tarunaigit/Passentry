import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { hasOpenPasses } from "../../utils/festivalDays";
import { DEFAULT_POSTER } from "./EventPoster";
import { EventRing } from "./EventRing";

export function featuredEvent(events) {
  const available = events.filter((e) => hasOpenPasses(e));
  return (
    available.find((e) => e.category === "Proshow") ||
    available.find((e) => e.featured) ||
    available[0] ||
    events[0]
  );
}

// Order all available, bookable events (not ended, seats still left),
// starting with the highlight and spanning distinct categories first.
function pickShowcaseEvents(events, highlight) {
  const available = events.filter((e) => hasOpenPasses(e));
  const chosen = [];
  const usedIds = new Set();
  const usedCategories = new Set();
  const push = (ev) => {
    if (!ev || !hasOpenPasses(ev) || usedIds.has(ev._id)) return;
    chosen.push(ev);
    usedIds.add(ev._id);
    if (ev.category) usedCategories.add(ev.category);
  };
  push(highlight);
  for (const ev of available) {
    if (ev.category && !usedCategories.has(ev.category)) push(ev);
  }
  for (const ev of available) {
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

export function PassShowcase({ events = [], highlight = featuredEvent(events) }) {
  const navigate = useNavigate();

  const ringEvents = useMemo(
    () =>
      pickShowcaseEvents(events, highlight).map((ev) => ({
        _id: ev._id,
        title: ev.title,
        category: ev.category,
        image: resolveImage(ev),
        startsAt: ev.startsAt,
        venue: ev.venue,
        price: ev.price,
        seatsLeft: ev.seatsLeft,
      })),
    [events, highlight],
  );

  return (
    <EventRing
      events={ringEvents}
      onBook={(event) => {
        if (event?._id) navigate(`/events/${event._id}`);
      }}
    />
  );
}
