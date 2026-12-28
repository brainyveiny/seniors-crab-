// School calendar for India's current Seniors rollout. Explicit time zone keeps
// the same instant consistent across server and browser, including midnight.
const SCHOOL_TIME_ZONE = "Asia/Kolkata";
const parts = new Intl.DateTimeFormat("en-GB", {
  timeZone: SCHOOL_TIME_ZONE, year: "numeric", month: "numeric", day: "numeric",
  hour: "numeric", minute: "numeric", hourCycle: "h23",
});
const examDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: SCHOOL_TIME_ZONE, day: "numeric", month: "short", year: "numeric",
});

export function homeCalendar(instant: Date | string | number) {
  const values = Object.fromEntries(parts.formatToParts(new Date(instant)).map(({ type, value }) => [type, Number(value)]));
  const day = Date.UTC(values.year, values.month - 1, values.day);
  return { day, weekday: new Date(day).getUTCDay() || 7, hour: values.hour, minute: values.minute };
}

export function homeDaysUntil(due: Date | string | number, now: Date | string | number) {
  return (homeCalendar(due).day - homeCalendar(now).day) / 86_400_000;
}

export function homeExamDate(value: Date | string | number) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : examDate.format(date);
}
