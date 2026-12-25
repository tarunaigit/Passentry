// Turn explicit time, group, category, and cost limits into planner constraints.
export function readRequest(text, days) {
  const query = text.toLowerCase();

  // Budget parsing (supports "₹1,200", "rs 500", "budget 1000", "under 500", "within 800", "max 600", "free", "₹0")
  const isFreeOnly =
    /\b(?:free|no spend|zero budget|without paying|don'?t want to pay|₹\s*0\b)\b/i.test(
      text,
    );
  const currency =
    text.match(
      /(?:₹|rs\.?\s*|inr\s*|budget(?:\s*(?:of|is|:))?\s*|under\s*|below\s*|within\s*|max(?:imum)?\s*|up\s*to\s*₹?)\s*([\d,]+)/i,
    ) || text.match(/([\d,]+)\s*(?:rupees|rs\b|inr\b|budget\b)/i);
  const budget = isFreeOnly ? "0" : (currency?.[1] || "").replaceAll(",", "");

  // Group size parsing (supports "group of 4", "4-person squad", "4 friends", "for 3", "3 of us", "me and 2 friends", "solo")
  const meAnd = text.match(
    /\bme\s+and\s+(\d{1,2})\s+(?:friends|people|students|mates)\b/i,
  );
  const party =
    text.match(/(?:group|squad|team|party)\s+of\s+(\d{1,2})\b/i) ||
    text.match(
      /\b(\d{1,2})[ -]?(?:people|person|students|friends|members|mates)\b/i,
    ) ||
    text.match(/\b(\d{1,2})\s+of\s+us\b/i) ||
    text.match(/\bfor\s+(\d{1,2})\b(?!\s*(?:min|hour|hr|day|event|pass))/i);
  const size = meAnd
    ? Math.max(1, 1 + Number(meAnd[1]))
    : /\b(?:solo|alone|just me|only me|myself)\b/i.test(text)
      ? 1
      : Math.max(1, Number(party?.[1] || 1));

  // Break duration parsing (supports "no break", "15 min break", "15-minute breaks", "1 hour break")
  const noBreak = /\b(?:no|zero|without)\s+(?:break|gap|buffer)/i.test(text);
  const hourBreak = text.match(
    /\b(\d+)\s*(?:hour|hr)s?\s*(?:of\s*)?(?:break|gap|between|buffer)/i,
  );
  const breakTime = text.match(
    /\b(\d{1,3})[ -]?(?:min(?:ute)?s?)\s*(?:of\s*)?(?:break|gap|between|buffer)/i,
  );
  const gap = noBreak
    ? 0
    : hourBreak
      ? Math.min(240, Number(hourBreak[1]) * 60)
      : breakTime
        ? Math.min(240, Number(breakTime[1]))
        : 15;

  // Pass/event count parsing
  const count = text.match(
    /\b(\d{1,2})\s+(?:events|passes|activities|shows)\b/i,
  );
  const limit = count ? Math.min(10, Math.max(1, Number(count[1]))) : 4;

  // Category detection from natural language keywords
  const categories = [];
  if (
    /\b(?:tech|coding|code|hack(?:athon)?|robot|bot|ctf|cyber|ai|ml|programming|developer|software)\b/i.test(
      text,
    )
  ) {
    categories.push("Tech");
  }
  if (
    /\b(?:cultural|music|sing|open\s*mic|quiz|band|dance|acoustic|indie|poetry|art|comedy)\b/i.test(
      text,
    )
  ) {
    categories.push("Cultural");
  }
  if (
    /\b(?:workshop|design|ux|ui|photo|camera|bootcamp|clinic|session|talk|seminar|learn)\b/i.test(
      text,
    )
  ) {
    categories.push("Workshops");
  }
  if (
    /\b(?:pro\s*-?\s*show|concert|edm|dj|live\s*show|headline|closing\s*night|coastline)\b/i.test(
      text,
    )
  ) {
    categories.push("Proshow");
  }
  if (
    /\b(?:gaming|game|esports?|valorant|bgmi|fifa|lan|tournament|console|ps5|arcade)\b/i.test(
      text,
    )
  ) {
    categories.push("Gaming");
  }
  if (
    /\b(?:sports?|football|futsal|cricket|basketball|badminton|chess|athletics|match|fitness|marathon|run)\b/i.test(
      text,
    )
  ) {
    categories.push("Sports");
  }
  const strictCategory =
    categories.length > 0 && /\b(?:only|just)\b/i.test(text) && !isFreeOnly;

  // Day selection (supports weekdays, dates, ISO keys, "today", "tomorrow", "day 1/2/3")
  const words = query.split(/[^a-z0-9]+/);
  const selected = [];
  const addDay = (d) => {
    if (d && !selected.some((x) => x.key === d.key)) selected.push(d);
  };

  if (/\btoday\b/i.test(text)) addDay(days[0]);
  if (/\btomorrow\b/i.test(text)) addDay(days[1] || days[0]);
  const dayNums = [...text.matchAll(/\bday\s*(\d)\b/gi)];
  for (const m of dayNums) {
    const idx = Number(m[1]) - 1;
    if (days[idx]) addDay(days[idx]);
  }
  for (const day of days) {
    const parts = day.label.replaceAll(",", "").split(" ");
    const [weekday, date, month] = parts;
    const fullWeekday = day.date
      .toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })
      .toLowerCase();
    const match =
      words.includes(weekday.toLowerCase()) ||
      words.includes(fullWeekday) ||
      query.includes((date + " " + month).toLowerCase()) ||
      query.includes((month + " " + date).toLowerCase()) ||
      query.includes(day.key);
    if (match) addDay(day);
  }

  return {
    interests: text,
    categories,
    strictCategory,
    days: selected.map((day) => day.key),
    size,
    budget:
      budget &&
      size > 1 &&
      !/\b(?:each|per\s*(?:person|student|head))\b/i.test(text)
        ? String(Math.floor(Number(budget) / size))
        : budget,
    gap,
    limit,
  };
}

export function organizerRows(events, request, now) {
  const query = request.toLowerCase();
  const upcoming = events.filter(
    (e) =>
      !["Cancelled", "Completed"].includes(e.status) &&
      Date.parse(e.endsAt) > now,
  );
  const matches = upcoming.filter((e) =>
    [e.title, e.venue, e.gate, e.category].some(
      (x) => x && query.includes(x.toLowerCase()),
    ),
  );
  return (matches.length ? matches : upcoming)
    .map((event) => {
      const overlaps = upcoming.filter(
        (other) =>
          other._id !== event._id &&
          Date.parse(other.startsAt) < Date.parse(event.endsAt) &&
          Date.parse(event.startsAt) < Date.parse(other.endsAt),
      );
      const venue = overlaps.filter((e) => e.venue === event.venue);
      const gate = overlaps.filter((e) => e.gate === event.gate);
      const fill = Math.round((100 * event.bookedCount) / event.capacity);
      const recommendation = venue.length
        ? "Review the venue clash with " +
          venue.map((e) => e.title).join(", ") +
          "."
        : gate.length
          ? "Split entry queues at " +
            event.gate +
            " with " +
            gate.map((e) => e.title).join(", ") +
            "."
          : fill >= 80 || !event.seatsLeft
            ? "Prepare a separate queue for pass holders and monitor remaining seats."
            : "No simultaneous events share this venue or gate.";
      return { ...event, fill, recommendation };
    })
    .sort((a, b) =>
      /capacity|seats|popular/i.test(query)
        ? b.fill - a.fill
        : Date.parse(a.startsAt) - Date.parse(b.startsAt),
    );
}
