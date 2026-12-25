const options = {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
};
const time = new Intl.DateTimeFormat("en-IN", options);
const dateTime = new Intl.DateTimeFormat("en-IN", {
  ...options,
  weekday: "short",
  day: "numeric",
  month: "short",
});
export const formatISTTime = (date) =>
  time.format(new Date(date)).toUpperCase() + " IST";
export const formatIST = (date) =>
  dateTime
    .format(new Date(date))
    .replace(",", " ·")
    .replace(/am|pm/i, (m) => m.toUpperCase()) + " IST";
