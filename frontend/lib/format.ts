const number = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });

export const formatNumber = (value: number) => number.format(value);
export const formatCompact = (value: number) => compact.format(value);

export function formatMoney(value: number | null | undefined, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value ?? 0);
}

/** All times are shown in UTC, as they are stored, so that two readers always see the same time. */
export const formatDate = (value: string | null | undefined) => (value ? date.format(new Date(value)) : "–");
export const formatShortDate = (value: string) => shortDate.format(new Date(value));
export const formatDateTime = (value: string | null | undefined) =>
  value ? `${date.format(new Date(value))}, ${time.format(new Date(value))}` : "–";

const ABBREVIATIONS = ["ATM", "POS"];

/** UNDER_REVIEW -> Under review */
export function label(value: string): string {
  if (ABBREVIATIONS.includes(value)) return value;
  const words = value.replaceAll("_", " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** minEachWay -> Min each way. A rule number such as R10 stays as it is. */
/** Rules have a readable name already; alerts entered by a script may carry a code. */
export const alertName = (type: string) => (/^[A-Z_]+$/.test(type) ? label(type) : type);

export const parameterLabel = (name: string) =>
  /^R\d+$/.test(name) ? name : label(name.replace(/([a-z])([A-Z])/g, "$1 $2"));

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

/** The time between two moments in the largest fitting unit. */
export function formatGap(from: string, to: string): string {
  const minutes = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000);
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `${Math.round(minutes / 1440)} days`;
}
