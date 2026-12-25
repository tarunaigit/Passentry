const istDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const eventDateIST = (instant) => istDate.format(new Date(instant));

export function festivalDays(dates) {
  return dates.map((key) => {
    const date = new Date(key + "T00:00:00Z");
    const format = (options) =>
      date.toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
    return {
      key,
      date,
      short: format({ weekday: "short", day: "numeric", month: "short" }),
      label: format({
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    };
  });
}

export function hasOpenPasses(event, now = Date.now()) {
  return (
    event.status === "Published" &&
    event.seatsLeft > 0 &&
    Date.parse(event.endsAt) > now
  );
}

export function eventStatus(event, now = Date.now()) {
  if (event?.status === "Cancelled") return "Cancelled";
  if (event?.status === "Completed" || Date.parse(event?.endsAt) <= now)
    return "Ended";
  if (event?.status === "Sold out" || event?.seatsLeft === 0) return "Sold out";
  return event?.status;
}
