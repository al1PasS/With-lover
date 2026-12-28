import { LunarYear, Solar } from "lunar-typescript";

import { today } from "./dates";

// The library retains only its last year. Several birthdays can alternate
// between years; share the calendar data, never the personal dates.
const years = new Map<number, LunarYear>();
function calendarYear(year: number) {
  const saved = years.get(year);
  if (saved) return saved;
  const value = LunarYear.fromYear(year);
  if (years.size >= 10) years.clear();
  years.set(year, value);
  return value;
}

/** Birthday recurrence uses the regular lunar month, not a leap month. */
export function nextLunarBirthday(
  month: number,
  day: number,
  now = today(),
): string {
  if (
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    !Number.isInteger(day) ||
    day < 1 ||
    day > 30
  ) {
    throw new Error("无效的农历生日");
  }
  const year = Number(now.slice(0, 4));
  const firstMonth = calendarYear(year).getMonth(1)!;
  const newYear = Solar.fromJulianDay(firstMonth.getFirstJulianDay()).toYmd();
  const lunarYear = now < newYear ? year - 1 : year;
  // Use bundled calendar calculations: Android WebViews may omit Chinese ICU
  // data or formatToParts. Positive lunar months exclude the leap month.
  for (let candidate = lunarYear; candidate < lunarYear + 8; candidate++) {
    const regularMonth = calendarYear(candidate).getMonth(month);
    if (!regularMonth || regularMonth.getDayCount() < day) continue;
    const result = Solar.fromJulianDay(
      regularMonth.getFirstJulianDay() + day - 1,
    ).toYmd();
    if (result >= now) return result;
  }
  throw new Error("无法计算下一次农历生日");
}
