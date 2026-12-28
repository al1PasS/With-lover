// Locale output varies across browser/ICU versions (en-CA may use MM/DD/YYYY).
// Date calculations require YYYY-MM-DD, regardless of the device's locale/timezone.
export const today = () =>
  new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
export const dayDiff = (from: string, to = today()) =>
  Math.round(
    (Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) /
      86400000,
  );
export function nextAnniversary(date: string, now = today()) {
  const [y, m, d] = date.split("-").map(Number);
  let year = Number(now.slice(0, 4));
  const candidate = (n: number) =>
    `${n}-${String(m).padStart(2, "0")}-${String(Math.min(d, new Date(Date.UTC(n, m, 0)).getUTCDate())).padStart(2, "0")}`;
  let result = candidate(year);
  if (result < now) result = candidate(++year);
  return result;
}

const postClock = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function postTime(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? postClock.format(timestamp) : value;
}
