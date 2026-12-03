import { COUNTRIES, findCountry, normalize } from "./countries";
import { LISTENING_TIMES, MONTHS, STAR_SIGNS, type TwinClues } from "./types";

/** The three screens Wrapped shows about an Audio Twin. */
export type TwinCard = "twin" | "song" | "connection";
export interface TwinReading {
  /** Which screens were recognised in the text. */
  cards: TwinCard[];
  /** Only what was actually found; the person checks it before it is sent. */
  clues: Partial<TwinClues>;
}
export interface WrappedRecognition {
  text: string;
  reading: TwinReading;
}

const squash = (value: string) =>
  value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** Drops the stray marks recognition leaves at either end of a line. */
const tidy = (line: string) =>
  line
    .replace(/^[^\p{L}\p{N}(]+/u, "")
    .replace(/[^\p{L}\p{N}.!?)]+$/u, "")
    .trim();
const words = (line: string) => line.match(/\p{L}{2,}/gu) ?? [];

/** Edit distance, for telling "Novernber" is November. */
function distance(left: string, right: string) {
  let row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const next = [i];
    for (let j = 1; j <= right.length; j++)
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[right.length];
}
/** Finds one of `options` in `text`, forgiving a one-letter slip in the longer words. */
function findOption<T extends string>(text: string, options: readonly T[]) {
  const lower = text.toLowerCase();
  // Longest first, so "late night" is not read as "night".
  const ordered = [...options].sort((a, b) => b.length - a.length);
  for (const option of ordered)
    if (new RegExp(`\\b${option.toLowerCase()}\\b`).test(lower)) return option;
  // "rn" for "m" is recognition's favourite mistake, so try each word both ways.
  const seen = (lower.match(/[a-z]+/g) ?? []).flatMap((word) => [
    word,
    word.replace(/rn/g, "m"),
  ]);
  for (const option of ordered) {
    const target = option.toLowerCase();
    if (target.length < 6 || target.includes(" ")) continue;
    if (
      seen.some(
        (word) =>
          Math.abs(word.length - target.length) <= 1 &&
          distance(word, target) <= 1,
      )
    )
      return option;
  }
}

/** The listed country a piece of recognised text names, forgiving one wrong letter. */
function readCountry(text: string) {
  const exact = findCountry(text);
  if (exact) return exact;
  const seen = normalize(text);
  if (seen.length < 6) return undefined;
  return COUNTRIES.find((name) => {
    const target = normalize(name);
    return (
      Math.abs(target.length - seen.length) <= 1 && distance(seen, target) <= 1
    );
  });
}

/** "My Audio Twin": where they are, age, star sign, listening time, join date. */
function readTwinCard(lines: string[], clues: Partial<TwinClues>) {
  const find = (pattern: RegExp) =>
    lines.findIndex((line) => pattern.test(line));
  // A label's value is beside it or on one of the next few lines, depending on
  // whether the two columns were read as rows or as separate blocks.
  const near = (index: number, label: RegExp, reach: number) =>
    [
      lines[index].replace(label, "\n").split("\n").pop() ?? "",
      ...lines.slice(index + 1, index + 1 + reach),
    ].join("\n");

  // Without one of the card's own labels this is some other screen, and a
  // stray "age" or a zodiac name in it means nothing.
  if (
    find(
      /located\s*close\s*to|star\s*sign|usually\s*listens|joined\s*spotify/i,
    ) < 0
  )
    return;
  const isLabel = (line: string) =>
    /^\W*(?:age|star\s*sign|usually|joined)\b/i.test(line);

  const where = find(/located\s*close\s*to/i);
  if (where >= 0) {
    const beside = lines[where].replace(/^.*located\s*close\s*to\s*:?/i, "");
    const rest = lines.slice(where + 1).filter((line) => !isLabel(line));
    // "City, Country", which a long name may break after the comma.
    let place = tidy(beside) ? beside : (rest.shift() ?? "");
    if (/,\s*$/.test(place) && rest.length) place += ` ${rest[0]}`;
    const cut = place.lastIndexOf(",");
    const country = cut < 0 ? undefined : readCountry(place.slice(cut + 1));
    // The country box is a list. If what follows the comma is not a country
    // ("Austin, Texas"), keep the whole place as the city so nothing is lost.
    const city = tidy(country ? place.slice(0, cut) : place);
    if (city) clues.city = city.slice(0, 80);
    if (country) clues.country = country;
  }

  const label = /^\W*age(?=\s|$)/i;
  const age = find(label);
  if (age >= 0) {
    // Two or three digits standing alone: not a rank, and not the join year.
    for (const [, digits] of near(age, label, 3).matchAll(
      /(?<!\d)(\d{2,3})(?!\d)/g,
    )) {
      const value = Number(digits);
      if (value >= 13 && value <= 110) {
        clues.age = value;
        break;
      }
    }
  }

  const sign = find(/star\s*sign/i);
  if (sign >= 0) {
    const found = findOption(near(sign, /star\s*sign/i, 3), STAR_SIGNS);
    if (found) clues.starSign = found;
  }

  const listens = find(/usually\s*listens/i);
  if (listens >= 0) {
    const found = findOption(
      near(listens, /usually\s*listens/i, 3),
      LISTENING_TIMES,
    );
    if (found) clues.listeningTime = found;
  }

  const joined = find(/joined\s*spotify/i);
  if (joined >= 0) {
    const text = near(joined, /joined\s*spotify/i, 4);
    const month = findOption(text, MONTHS);
    if (month) clues.joinedMonth = MONTHS.indexOf(month) + 1;
    const year = text.match(/(?<!\d)(20[0-2]\d)(?!\d)/);
    if (year && Number(year[1]) >= 2006 && Number(year[1]) <= 2026)
      clues.joinedYear = Number(year[1]);
  }
}

/** "From your twin's library": a title, its artists, and a play count. */
function readSongCard(lines: string[], clues: Partial<TwinClues>) {
  const played = lines.findIndex((line) => /played\s+it\b/i.test(line));
  if (played < 0) return;
  const plays = `${lines[played]} ${lines[played + 1] ?? ""}`.match(
    /played\s+it\s+(\d[\d,.]*)\s+times?/i,
  );
  const count = plays ? Number(plays[1].replace(/[,.]/g, "")) : 0;
  if (Number.isInteger(count) && count >= 1 && count <= 1_000_000)
    clues.songPlays = count;

  // Reading upwards from that sentence: the artists, then the title, then
  // (after the cover art) the "From your twin's library" heading.
  const heading = lines.findLastIndex(
    (line, index) => index < played && /library/i.test(line),
  );
  const above = lines
    .slice(heading + 1, played)
    .map(tidy)
    .filter((line) => squash(line).length >= 2);
  const artist = above.pop();
  if (!artist || !above.length) return;
  clues.songArtist = artist.slice(0, 120);

  // A long title wraps. The small "now playing" line at the top repeats it in
  // full, so use that to tell title lines from lettering on the cover art.
  const top = lines
    .slice(0, Math.max(heading, 0))
    .map(squash)
    .find((line) => line.includes(squash(artist)));
  const spoken = top?.slice(0, top.indexOf(squash(artist))) ?? "";
  let title = above[above.length - 1];
  for (let count = 2; count <= Math.min(3, above.length); count++) {
    const longer = above.slice(-count).join(" ");
    if (spoken.endsWith(squash(longer))) title = longer;
  }
  clues.song = title
    // In Wrapped's display type a number runs into the word after it: "2On".
    .replace(/(\d)(\p{Lu}\p{Ll})/gu, "$1 $2")
    .slice(0, 120);
}

/** "How we're connected": a few sentences, copied as they are. */
function readConnectionCard(lines: string[], clues: Partial<TwinClues>) {
  const heading = lines.findIndex((line) =>
    /how\s+we['’]?re\s+connected/i.test(line),
  );
  const opening = lines.findIndex((line) =>
    /^we\s+(?:both|each)\b/i.test(line),
  );
  if (heading < 0 && opening < 0) return;
  const body: string[] = [];
  for (const raw of lines.slice(opening >= 0 ? opening : heading + 1)) {
    if (/spotify\s*\.?\s*com|\/wrapped/i.test(raw)) break;
    const line = raw.replace(/\s+/g, " ").trim();
    const ended = !body.length || /[.!?]$/.test(body[body.length - 1]);
    // The photos on the card read as scraps of letters. A new sentence has to
    // look like one; a line carrying on a sentence only has to be words.
    const fits = ended
      ? /^\p{Lu}/u.test(line) && words(line).length >= 4
      : words(line).length >= 2;
    if (fits) body.push(line);
    else if (body.length) break;
  }
  if (body.length)
    clues.connection = body
      .join(" ")
      // The one slip seen often enough to be worth mending.
      .replace(/\basa(?= top genre)/gi, "as a")
      .slice(0, 600);
}

/** Picks out whatever the three Audio Twin screens say from recognised text. */
export function parseTwinCards(text: string): TwinReading {
  const lines = text
    .slice(0, 20_000)
    .replace(/\r/g, "")
    .normalize("NFKC")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const cards: TwinCard[] = [];
  const clues: Partial<TwinClues> = {};
  const readers: [TwinCard, typeof readTwinCard][] = [
    ["twin", readTwinCard],
    ["song", readSongCard],
    ["connection", readConnectionCard],
  ];
  for (const [card, read] of readers) {
    const found: Partial<TwinClues> = {};
    read(lines, found);
    if (Object.keys(found).length) cards.push(card);
    Object.assign(clues, found);
  }
  return { cards, clues };
}

const READING_WIDTH = 1440;
/**
 * A card saved from a chat or a share sheet is often a shrunken copy. Text
 * recognition is far steadier when the type is about the size it is on a phone.
 */
async function enlarge(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(2.5, READING_WIDTH / bitmap.width);
      if (scale < 1.1) return file;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext("2d");
      if (!context) return file;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob>((resolve) =>
        canvas.toBlob((blob) => resolve(blob ?? file), "image/png"),
      );
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}

/** Runs OCR locally in a browser worker. Source pixels never leave the device. */
export async function recognizeWrapped(
  file: File,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<WrappedRecognition> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("Choose a PNG, JPG, or WebP image.");
  }
  if (file.size > 8 * 1024 * 1024)
    throw new Error("Choose an image smaller than 8 MB.");
  if (signal?.aborted)
    throw new DOMException("Image reading cancelled.", "AbortError");

  const { createWorker, PSM } = await import("tesseract.js");
  if (signal?.aborted)
    throw new DOMException("Image reading cancelled.", "AbortError");
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
  let stopped = false;
  let progress = 0;
  let rejectStop: (reason: Error) => void = () => {};
  const stop = new Promise<never>((_, reject) => {
    rejectStop = reject;
  });
  const cancel = () => {
    stopped = true;
    rejectStop(new DOMException("Image reading cancelled.", "AbortError"));
  };
  signal?.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(() => {
    stopped = true;
    rejectStop(
      new Error(
        "Image reading took too long. Try a clearer crop, or enter the details by hand.",
      ),
    );
  }, 120_000);

  try {
    const recognition = (async () => {
      const [image, created] = await Promise.all([
        enlarge(file),
        createWorker("eng", 1, {
          workerPath: "/ocr/worker.min.js",
          corePath: "/ocr",
          langPath: "/ocr",
          gzip: true,
          logger: ({ status, progress: value }) => {
            if (stopped) return;
            const next =
              status === "recognizing text" ? 15 + value * 84 : value * 14;
            progress = Math.max(progress, Math.round(next));
            onProgress?.(progress);
          },
        }),
      ]);
      worker = created;
      if (stopped) {
        await worker.terminate();
        throw new DOMException("Image reading cancelled.", "AbortError");
      }
      // The cards are one column of centred text; reading them that way keeps
      // each line whole, where the sparse mode breaks up the large display type.
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN });
      const result = await worker.recognize(image);
      if (stopped)
        throw new DOMException("Image reading cancelled.", "AbortError");
      const text = result.data.text.trim();
      if (!text)
        throw new Error(
          "No readable text found. Try a clearer screenshot, or enter the details by hand.",
        );
      onProgress?.(100);
      return { text, reading: parseTwinCards(text) };
    })();
    return await Promise.race([recognition, stop]);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
    stopped = true;
    await worker?.terminate();
  }
}
