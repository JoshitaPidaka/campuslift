const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "Good morning" etc. for the given time */
export function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 5) return "Good evening";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** "08:10" -> "8:10 am" */
export function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const ampm = h >= 12 ? "pm" : "am";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function isoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Monday = 0, like the API */
export function weekday(iso: string) {
  return (parseDate(iso).getDay() + 6) % 7;
}

export function dayName(iso: string) {
  return DAYS[weekday(iso)];
}

/** "Today", "Tomorrow" or "Thu 11 Dec" */
export function relDay(iso: string) {
  const today = isoDate(new Date());
  const tomorrow = isoDate(new Date(Date.now() + 86400000));
  if (iso === today) return "Today";
  if (iso === tomorrow) return "Tomorrow";
  return parseDate(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export function longDate(d = new Date()) {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

export function repeatLabel(days: number[]) {
  if (!days?.length) return "One-off";
  const s = [...days].sort().join(",");
  if (s === "0,1,2,3,4") return "Weekdays";
  if (s === "0,1,2,3,4,5") return "Mon to Sat";
  if (s === "0,1,2,3,4,5,6") return "Every day";
  return days.map((d) => DAY_SHORT[d]).join(", ");
}

export const rupees = (n: number) => `₹${n}`;

export function nowHHMM(addMin = 0) {
  const d = new Date(Date.now() + addMin * 60000);
  return `${String(d.getHours()).padStart(2, "0")}:${String(Math.floor(d.getMinutes() / 5) * 5).padStart(2, "0")}`;
}

export const FEATURE_LABEL: Record<string, string> = {
  spare_helmet: "Helmet provided",
  quiet: "Quiet ride",
  bag_space: "Pillion bag space",
};

export const RATING_TAG_LABEL: Record<string, string> = {
  on_time: "On time",
  clear_communication: "Clear communication",
  respectful: "Respectful",
  easy_pickup: "Easy pickup",
  safe_riding: "Safe riding",
};

/** "98765 43210" -> "98••• ••210" */
export function maskPhone(p: string) {
  const d = p.replace(/\D/g, "").slice(-10);
  if (d.length < 10) return p;
  return `+91 ${d.slice(0, 2)}••• ••${d.slice(7)}`;
}

export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function prettyDate(iso: string) {
  return new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
