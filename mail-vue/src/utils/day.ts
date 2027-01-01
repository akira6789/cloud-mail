import dayjs from "dayjs";
import "dayjs/locale/zh-cn";
import "dayjs/locale/vi";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { useSettingStore } from "@/store/setting";
const settingStore = useSettingStore();
dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.locale(settingStore.lang === "zh" ? "zh-cn" : settingStore.lang || "vi");
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export function fromNow(date: string | Date) {
  const d = dayjs.utc(date).tz(timeZone),
    now = dayjs();
  const diffSeconds = now.diff(d, "second"),
    diffMinutes = now.diff(d, "minute"),
    diffHours = now.diff(d, "hour");
  const isToday = now.isSame(d, "day");
  if (settingStore.lang === "en") {
    if (isToday) {
      if (diffSeconds < 60) return "Just now";
      if (diffMinutes < 60) return `${diffMinutes} min ago`;
      if (diffHours < 2)
        return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
      return d.format("hh:mm A");
    }
    if (now.subtract(1, "day").isSame(d, "day")) return d.format("MMM D");
    return d.year() === now.year() ? d.format("MMM D") : d.format("YYYY/MM/DD");
  }
  if (settingStore.lang === "vi") {
    if (isToday) {
      if (diffSeconds < 60) return "Vừa xong";
      if (diffMinutes < 60) return `${diffMinutes} phút trước`;
      if (diffHours < 2) return "1 giờ trước";
      return d.format("HH:mm");
    }
    if (now.subtract(1,"day").isSame(d,"day")) return `Hôm qua ${d.format("HH:mm")}`;
    if (now.subtract(2,"day").isSame(d,"day")) return `Hôm kia ${d.format("HH:mm")}`;
    return d.format(d.year()===now.year()?"DD/MM":"DD/MM/YYYY");
  }
  if (isToday) {
    if (diffSeconds < 60) return "几秒前";
    if (diffMinutes < 60) return `${diffMinutes}分钟前`;
    if (diffHours >= 1 && diffHours < 2) return "1小时前";
    return d.format("HH:mm");
  }
  if (now.subtract(1, "day").isSame(d, "day"))
    return `昨天 ${d.format("HH:mm")}`;
  if (now.subtract(2, "day").isSame(d, "day"))
    return `前天 ${d.format("HH:mm")}`;
  return d.year() === now.year() ? d.format("M月D日") : d.format("YYYY/M/D");
}

export function updateNow(date: string | Date) {
  return fromNow(date);
}
export function formatDetailDate(time: string | Date) {
  const d = dayjs.utc(time).tz(timeZone),
    now = dayjs();
  if (settingStore.lang === "vi") return d.locale("vi").format("dddd, DD/MM/YYYY HH:mm");
  return settingStore.lang === "en"
    ? now.year() === d.year()
      ? d.format("ddd, MMM D, h:mm A")
      : d.format("ddd, MMM D, YYYY, h:mm A")
    : d.format("YYYY年M月D日 ddd HH:mm");
}
export function tzDayjs(time: string | Date) {
  return dayjs.utc(time).tz(timeZone);
}
export function toUtc(time: string | Date) {
  return dayjs(time).utc();
}
export function setExtend(lang: string) {
  dayjs.locale(lang === "zh" ? "zh-cn" : lang);
}
