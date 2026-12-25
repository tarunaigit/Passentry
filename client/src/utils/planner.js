import { eventDateIST } from "./festivalDays.js";

const stop = new Set(
  "a an the and or of to in for with at is my i want like enjoy event events on your by from this that me".split(
    " ",
  ),
);
const words = (text) =>
  (text.toLowerCase().match(/[\p{L}\d]+/gu) || [])
    .filter((word) => !stop.has(word))
    .map((word) => (word.length > 4 ? word.replace(/s$/, "") : word));

// Fit TF-IDF vectors to this festival. Blend the student's interests with
// the centroid of their bookings, then rank events by cosine similarity.
function train(events, interests, booked) {
  const frequency = new Map();
  const docs = events.map((event) => {
    const terms = words(
      [event.title, event.title, event.category, event.description].join(" "),
    );
    for (const term of new Set(terms))
      frequency.set(term, (frequency.get(term) || 0) + 1);
    return terms;
  });
  function vector(terms) {
    const v = new Map();
    for (const t of terms) {
      if (frequency.has(t)) v.set(t, (v.get(t) || 0) + 1);
    }
    for (const [t, n] of v)
      v.set(
        t,
        (1 + Math.log(n)) *
          (1 + Math.log((1 + docs.length) / (1 + frequency.get(t)))),
      );
    const norm = Math.sqrt([...v.values()].reduce((sum, n) => sum + n * n, 0));
    for (const [t, n] of v) v.set(t, n / norm);
    return v;
  }
  const vectors = docs.map(vector);
  const query = vector(words(interests));
  const history = vectors.filter((_, i) => booked.has(events[i]._id));
  const similarity = (v, profile) => {
    let score = 0;
    for (const [term, weight] of profile) score += weight * (v.get(term) || 0);
    return score;
  };
  return vectors.map((v) => ({
    direct: similarity(v, query),
    related:
      history.reduce((sum, h) => sum + similarity(v, h), 0) /
      (history.length || 1),
    keywords: [...query.keys()].filter((t) => v.has(t)).slice(0, 2),
  }));
}

export const defaults = {
  interests: "",
  categories: [],
  days: [],
  budget: "",
  gap: 15,
  limit: 4,
  skipped: [],
};

export function overlaps(a, b, breakMinutes = 0) {
  const gap = breakMinutes * 60000;
  return a.start < b.end + gap && b.start < a.end + gap;
}

// Budget and event costs are in paise for the entire party.
export function additionBlocker(event, commitments, remaining, gap, now) {
  if (!event.booked && !event.pending) {
    if (event.start <= now) return "Already started";
    if (event.status !== "Published" || !event.seatsLeft)
      return "No seats available";
  }
  const others = commitments.filter((item) => item._id !== event._id);
  if (others.some((item) => overlaps(item, event))) return "Schedule conflict";
  if (others.some((item) => overlaps(item, event, gap)))
    return "Break too short";
  if (remaining !== null && event.due > Math.max(0, remaining))
    return "Over budget";
  return "";
}

// Calendar text is user-authored. Escape delimiters and fold long UTF-8 lines.
export function calendarFile(items) {
  const utc = (ms) =>
    new Date(ms).toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
  const escape = (value) =>
    String(value)
      .replace(/\\/g, "\\\\")
      .replace(/[\r\n]+/g, "\\n")
      .replace(/[,;]/g, "\\$&");
  const stamp = utc(Date.now());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Passentry//Fest Planner//EN",
  ];
  for (const event of items) {
    const prefix = event.booked
      ? ""
      : event.pending
        ? "[Payment pending] "
        : "[Not booked] ";
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + event._id + "@passentry.local",
      "DTSTAMP:" + stamp,
      "DTSTART:" + utc(event.start),
      "DTEND:" + utc(event.end),
      "SUMMARY:" + prefix + escape(event.title),
      "LOCATION:" +
        escape([event.venue, event.gate].filter(Boolean).join(", ")),
      "STATUS:" + (event.booked ? "CONFIRMED" : "TENTATIVE"),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  const encoder = new TextEncoder();
  return (
    lines
      .map((line) => {
        let output = "",
          size = 0;
        for (const char of line) {
          const bytes = encoder.encode(char).length;
          if (size + bytes > 75) {
            output += "\r\n ";
            size = 1;
          }
          output += char;
          size += bytes;
        }
        return output;
      })
      .join("\r\n") + "\r\n"
  );
}

export function planFest(events, tickets, prefs, now = Date.now()) {
  const booked = new Set(
    tickets
      .filter((t) => ["valid", "used"].includes(t.status))
      .map((t) => t.eventId?._id),
  );
  const holds = new Set(
    tickets
      .filter((t) => t.status === "pending_hold")
      .map((t) => t.eventId?._id),
  );
  const model = train(events, prefs.interests, booked);
  const gap = prefs.gap * 60000;
  const budget =
    prefs.budget === "" ? Infinity : Math.round(Number(prefs.budget) * 100);
  const clashes = (a, b) => overlaps(a, b, prefs.gap);
  const all = events
    .map((e, i) => {
      const { direct, related, keywords } = model[i];
      const favorite = prefs.categories.includes(e.category);
      const reason = keywords.length
        ? "Matches “" + keywords.join(" · ") + "”"
        : favorite
          ? e.category + " pick"
          : related > 0.12
            ? "Similar to your passes"
            : e.featured
              ? "Festival highlight"
              : e.price
                ? "Fits your budget"
                : "Free entry";
      return {
        ...e,
        start: Date.parse(e.startsAt),
        end: Date.parse(e.endsAt),
        day: eventDateIST(e.startsAt),
        booked: booked.has(e._id),
        pending: holds.has(e._id),
        score:
          1 +
          12 * direct +
          3 * related +
          (favorite ? 4 : 0) +
          (e.featured ? 0.2 : 0),
        cost: Math.round(e.price * 100),
        reason,
      };
    })
    .filter(
      (e) => e.end > now && !["Cancelled", "Completed"].includes(e.status),
    );
  const fixed = all.filter((e) => e.booked || e.pending);
  const visible = (e) =>
    (!prefs.days.length || prefs.days.includes(e.day)) &&
    (!prefs.strictCategory ||
      !prefs.categories.length ||
      prefs.categories.includes(e.category));
  const choices = all
    .filter(
      (e) =>
        visible(e) &&
        !e.booked &&
        !e.pending &&
        e.start > now &&
        e.status === "Published" &&
        e.seatsLeft > 0 &&
        !prefs.skipped.includes(e._id) &&
        !fixed.some((pass) => clashes(e, pass)),
    )
    .sort((a, b) => a.end - b.end);

  // Weighted interval scheduling with a sparse budget and pass-count constraint.
  const rows = [[{ cost: 0, score: 0, picks: [] }]];
  for (const [i, event] of choices.entries()) {
    let previous = i;
    while (previous && choices[previous - 1].end + gap > event.start)
      previous--;
    const candidates = rows[previous]
      .filter(
        (p) => p.cost + event.cost <= budget && p.picks.length < prefs.limit,
      )
      .map((p) => ({
        cost: p.cost + event.cost,
        score: p.score + event.score,
        picks: [...p.picks, event],
      }));
    const best = new Map();
    const frontier = [...rows[i], ...candidates]
      .sort((a, b) => a.cost - b.cost || b.score - a.score)
      .filter((p) => {
        if (best.get(p.picks.length) >= p.score) return false;
        best.set(p.picks.length, p.score);
        return true;
      });
    rows.push(frontier);
  }
  const commitments = fixed.filter(visible);
  const availableSlots = Math.max(0, prefs.limit - commitments.length);
  const winner = rows.at(-1).reduce((best, p) => {
    if (prefs.fields) {
      if (p.picks.length > availableSlots) return best;
      if (p.picks.length !== best.picks.length)
        return p.picks.length > best.picks.length ? p : best;
    }
    return p.score > best.score ? p : best;
  });
  const items = [...commitments, ...winner.picks].sort(
    (a, b) => a.start - b.start,
  );
  return {
    items,
    spend: winner.cost / 100,
    count: winner.picks.length,
    conflict: fixed.some(
      (a, i) => visible(a) && fixed.some((b, j) => i !== j && clashes(a, b)),
    ),
  };
}
