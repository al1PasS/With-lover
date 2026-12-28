import type { Anniversary } from "./types";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { dayDiff, nextAnniversary, today } from "./dates";

// User-provided dates. Birthday years are intentionally not inferred.
export const couple = {
  male: "杰杰",
  female: "雯晴",
};
export const personalAnniversaries: Anniversary[] = [
  {
    id: "first-chat",
    title: "第一次聊天",
    date: "2026-05-13",
    annual: false,
  },
  {
    id: "first-meeting",
    title: "第一次见面",
    date: "2026-06-19",
    annual: false,
  },
  { id: "together", title: "确认关系", date: "2026-09-12", annual: false },
  {
    id: "wenqing-lunar-birthday",
    title: "雯晴的生日",
    date: "", // Filled from the lunar date when displayed or edited.
    annual: true,
    lunar: { month: 7, day: 8 },
    dateLabel: "农历七月初八",
  },
  {
    id: "jiejie-solar-birthday",
    title: "杰杰的生日（公历）",
    date: nextAnniversary("2000-01-30"),
    annual: true,
    dateLabel: "公历 1 月 30 日",
  },
  {
    id: "jiejie-lunar-birthday",
    title: "杰杰的生日（农历）",
    date: "",
    annual: true,
    lunar: { month: 12, day: 28 },
    dateLabel: "农历腊月廿八",
  },
];
export function anniversaryLabel(a: Anniversary) {
  if (a.dateLabel) return a.dateLabel;
  if (a.lunar)
    return `农历${lunarMonthName(a.lunar.month)}月${lunarDayName(a.lunar.day)}`;
  const [y, m, d] = a.date.split("-").map(Number);
  return `${y} 年 ${m} 月 ${d} 日`;
}
function lunarMonthName(month: number) {
  return (
    ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"][
      month - 1
    ] || String(month)
  );
}
function lunarDayName(day: number) {
  if (day <= 10)
    return `初${["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"][day - 1]}`;
  if (day < 20)
    return `十${["一", "二", "三", "四", "五", "六", "七", "八", "九"][day - 11] || ""}`;
  if (day === 20) return "二十";
  if (day < 30)
    return `廿${["一", "二", "三", "四", "五", "六", "七", "八", "九"][day - 21] || ""}`;
  return "三十";
}
// The calendar library is only needed for visible lunar birthdays. Keep the
// calculation independent of unrelated app updates, including music and theme.
export function useAnniversaryDates(
  items: Anniversary[],
  limit: number,
  preview?: RefObject<HTMLElement | null>,
) {
  const visible = useMemo(() => items.slice(0, limit), [items, limit]);
  const needsLunar = visible.some((item) => item.lunar);
  const [calendar, setCalendar] = useState<typeof import("./lunar") | null>();
  useEffect(() => {
    if (!needsLunar || calendar !== undefined) return;
    const load = () =>
      void import("./lunar").then(setCalendar, () => setCalendar(null));
    if (!preview?.current || !window.IntersectionObserver) return load();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        load();
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(preview.current);
    return () => observer.disconnect();
  }, [needsLunar, calendar, preview]);
  const now = today();
  return useMemo(
    () =>
      visible.map((item) => {
        let date = item.date;
        if (item.lunar) {
          if (!calendar)
            return {
              item,
              timing: null,
              placeholder: calendar === null ? "农历加载失败" : "计算中…",
            };
          try {
            date = calendar.nextLunarBirthday(
              item.lunar.month,
              item.lunar.day,
              now,
            );
          } catch {
            return { item, timing: null, placeholder: "暂无法计算" };
          }
        } else if (item.annual) date = nextAnniversary(item.date, now);
        const days = dayDiff(now, date);
        return {
          item: item.date ? item : { ...item, date },
          timing: {
            date,
            days: Math.abs(days),
            label: days >= 0 ? "还有" : "已经",
          },
        };
      }),
    [visible, calendar, now],
  );
}
