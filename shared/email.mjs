export function collegeEmail(value, domain) {
  if (typeof value !== "string" || typeof domain !== "string") return false;
  const parts = value.trim().toLowerCase().split("@");
  return (
    parts.length === 2 &&
    /^[^\s@]+$/.test(parts[0]) &&
    parts[1] === domain.toLowerCase()
  );
}
