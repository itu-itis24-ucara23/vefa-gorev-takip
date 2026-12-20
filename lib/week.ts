/**
 * Hafta hesapları. Saat dilimi Europe/Istanbul, hafta Pazartesi başlar (ISO hafta).
 * Tarihler "yyyy-MM-dd" biçiminde düz tarih (date) olarak taşınır; saat bilgisi yoktur.
 */
import {
  addDays,
  addWeeks as dfAddWeeks,
  differenceInCalendarDays,
  format,
  formatDistanceStrict,
  getISOWeek,
  isValid,
  parseISO,
  startOfISOWeek,
} from "date-fns";
import { tr as trLocale } from "date-fns/locale";
import { formatInTimeZone } from "date-fns-tz";
import { t } from "@/lib/i18n/tr";

export const TIME_ZONE = "Europe/Istanbul";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "yyyy-MM-dd" → yerel gece yarısı Date (yalnızca takvim hesapları için) */
function toDate(day: string): Date {
  return parseISO(day);
}

function toDay(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function isValidDay(value: string | null | undefined): value is string {
  return !!value && DATE_RE.test(value) && isValid(toDate(value)) && toDay(toDate(value)) === value;
}

/** İstanbul'da bugünün tarihi */
export function today(now: Date = new Date()): string {
  return formatInTimeZone(now, TIME_ZONE, "yyyy-MM-dd");
}

/** Verilen günün haftasının Pazartesi'si */
export function weekStartOf(day: string): string {
  return toDay(startOfISOWeek(toDate(day)));
}

export function currentWeekStart(now: Date = new Date()): string {
  return weekStartOf(today(now));
}

export function isWeekStart(value: string | null | undefined): value is string {
  return isValidDay(value) && weekStartOf(value) === value;
}

export function addWeeks(weekStart: string, n: number): string {
  return toDay(dfAddWeeks(toDate(weekStart), n));
}

export function weekEnd(weekStart: string): string {
  return toDay(addDays(toDate(weekStart), 6));
}

export function isoWeekNumber(weekStart: string): number {
  return getISOWeek(toDate(weekStart));
}

/** "15–21 Aralık 2026", ay/yıl değişirse "29 Aralık 2025 – 4 Ocak 2026" */
export function formatWeekRange(weekStart: string): string {
  const start = toDate(weekStart);
  const end = addDays(start, 6);
  const opts = { locale: trLocale };
  if (start.getFullYear() !== end.getFullYear()) {
    return `${format(start, "d MMMM yyyy", opts)} – ${format(end, "d MMMM yyyy", opts)}`;
  }
  if (start.getMonth() !== end.getMonth()) {
    return `${format(start, "d MMMM", opts)} – ${format(end, "d MMMM yyyy", opts)}`;
  }
  return `${format(start, "d", opts)}–${format(end, "d MMMM yyyy", opts)}`;
}

/** "18 Ara" */
export function formatShortDate(day: string): string {
  return format(toDate(day), "d MMM", { locale: trLocale });
}

/** "18 Aralık 2026" */
export function formatLongDate(day: string): string {
  return format(toDate(day), "d MMMM yyyy", { locale: trLocale });
}

/** Zaman damgasını İstanbul saatiyle "18 Ara 2026 14:05" biçiminde yazar */
export function formatDateTime(timestamp: string): string {
  return formatInTimeZone(timestamp, TIME_ZONE, "d MMM yyyy HH:mm", { locale: trLocale });
}

/** "az önce", "5 dakika önce", "2 saat önce", "3 gün önce"; bir haftadan eskiyse tarih */
export function formatRelative(timestamp: string, now: Date = new Date()): string {
  const date = new Date(timestamp);
  const seconds = Math.max(0, (now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return t.time.justNow;
  if (seconds < 7 * 24 * 3600) {
    return formatDistanceStrict(date, now, { addSuffix: true, locale: trLocale });
  }
  return formatDateTime(timestamp);
}

/** Zaman damgasının İstanbul'daki takvim gününden bugüne geçen gün sayısı */
export function daysSince(timestamp: string, now: Date = new Date()): number {
  const day = formatInTimeZone(timestamp, TIME_ZONE, "yyyy-MM-dd");
  return differenceInCalendarDays(toDate(today(now)), toDate(day));
}

/** Bugünden teslim tarihine kalan gün (geçmişse negatif) */
export function daysUntil(day: string, now: Date = new Date()): number {
  return differenceInCalendarDays(toDate(day), toDate(today(now)));
}

export type DueState = "overdue" | "soon" | "normal";

/** Geçmişse kırmızı, 2 gün veya daha az kaldıysa turuncu */
export function dueState(day: string, now: Date = new Date()): DueState {
  const d = daysUntil(day, now);
  if (d < 0) return "overdue";
  if (d <= 2) return "soon";
  return "normal";
}
