const pad = (value: number) => String(value).padStart(2, "0");

// req: file.save
/** `wargame-YYYY-MM-DD-HHmm.json`, from the date's local fields on a 24-hour clock. */
export function gameFileName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `wargame-${day}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}
