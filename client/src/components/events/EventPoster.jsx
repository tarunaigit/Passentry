import React, { useState } from "react";

export const DEFAULT_POSTER = "/posters/concert.jpg";

// Existing events store the original illustrated poster paths in MongoDB.
const photos = {
  "/posters/code-sprint.svg": "code-sprint",
  "/posters/open-mic.svg": "open-mic",
  "/posters/design-jam.svg": "design-jam",
  "/posters/campus-quiz.svg": "campus-quiz",
  "/posters/coastline-live.svg": "coastline-live",
  "/posters/bot-lab.svg": "bot-lab",
  "/posters/photo-walk.svg": "photo-walk",
};

function defaultPhoto({ title = "", category }) {
  if (/quiz|trivia/i.test(title)) return "campus-quiz";
  if (/photo|camera/i.test(title)) return "photo-walk";
  if (/robot|bot lab|line follower/i.test(title)) return "bot-lab";
  if (/design|ux jam/i.test(title)) return "design-jam";
  if (/open mic|acoustic/i.test(title)) return "open-mic";
  if (/code|coding|hackathon/i.test(title)) return "code-sprint";
  if (category === "Tech") return "hackathon";
  if (category === "Workshops") return "workshop";
  if (category === "Proshow") return "coastline-live";
  return "concert";
}

export function EventPoster({
  event,
  alt = event.posterAlt || event.title,
  ...props
}) {
  const [failedUrl, setFailedUrl] = useState(null);
  const { posterUrl } = event;
  const stock = photos[posterUrl] || defaultPhoto(event);
  const src =
    posterUrl && posterUrl !== DEFAULT_POSTER && !photos[posterUrl]
      ? posterUrl
      : "/posters/" + stock + ".jpg";
  return (
    <img
      decoding="async"
      {...props}
      alt={alt}
      src={failedUrl === src ? DEFAULT_POSTER : src}
      onError={() => setFailedUrl(src)}
    />
  );
}
