import type { TwinClues } from "./types";

export interface WrappedSuggestions {
  topArtists?: string[];
  topSongs?: string[];
  genres?: string[];
  minutes?: number;
  twinClues?: Partial<TwinClues>;
}

export interface WrappedRecognition {
  text: string;
  suggestions: WrappedSuggestions;
}

const headings: Record<
  string,
  keyof Pick<WrappedSuggestions, "topArtists" | "topSongs" | "genres">
> = {
  "top artists": "topArtists",
  "top 5 artists": "topArtists",
  "top songs": "topSongs",
  "top 5 songs": "topSongs",
  "top tracks": "topSongs",
  "top 5 tracks": "topSongs",
  "top genres": "genres",
  "top 5 genres": "genres",
};

const signNames =
  "Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces";
const stopHeading =
  /^(?:your\s+)?(?:audio twin|minutes|time listened|listening age|total listening|top\s|wrapped|spotify|2026|you listened|you spent)|\b[\d,]+\s+minutes\b/i;

/** Conservative suggestions only. The caller must let the person review before applying. */
export function parseWrappedText(text: string): WrappedSuggestions {
  const source = text.slice(0, 20_000).replace(/\r/g, "").normalize("NFKC");
  const lines = source
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const suggestions: WrappedSuggestions = {};
  let section: "topArtists" | "topSongs" | "genres" | undefined;

  for (const line of lines) {
    const heading = line
      .toLowerCase()
      .replace(/^your\s+/, "")
      .replace(/[:.!]$/, "")
      .trim();
    if (headings[heading]) {
      section = headings[heading];
      continue;
    }
    if (stopHeading.test(line)) {
      section = undefined;
      continue;
    }
    if (!section || /^#?\d[.)]?$/.test(line)) continue;
    const entry = line.replace(/^#?\d(?:[.)]|\s)\s*/, "").trim();
    if (!entry || entry.length > 100 || /^[\d\s,.:/%-]+$/.test(entry)) continue;
    // A label means this is no longer a ranked list; don't mistake it for an artist.
    if (/^[\w\s]+:\s/.test(entry)) {
      section = undefined;
      continue;
    }
    const entries = suggestions[section] ?? [];
    if (
      !entries.some(
        (item) => item.toLocaleLowerCase() === entry.toLocaleLowerCase(),
      )
    )
      entries.push(entry);
    suggestions[section] = entries.slice(0, 5);
    if (entries.length === 5) section = undefined;
  }

  const minutes =
    source.match(/\b([\d][\d, .]{0,10})\s+minutes(?:\s+listened)?\b/i) ??
    source.match(
      /\b(?:minutes listened|listening minutes|total minutes)\s*[:\n]?\s*([\d][\d, .]{0,10})/i,
    );
  if (minutes) {
    const value = Number(minutes[1].replace(/[\s,.]/g, ""));
    if (Number.isInteger(value) && value > 0 && value <= 527_040)
      suggestions.minutes = value;
  }

  // Only parse personal clue labels inside an explicitly identified Audio Twin section.
  const twinStart = source.search(/\baudio twin\b|\byour twin\b/i);
  if (twinStart >= 0) {
    const twinText = source.slice(twinStart);
    const clues: Partial<TwinClues> = {};
    const valueAfterLabel = (label: string) => {
      const match = twinText.match(
        new RegExp(
          `(?:^|\\n)\\s*(?:your twin['’]s\\s+)?${label}\\s*:\\s*([^\\n]{1,80})`,
          "i",
        ),
      );
      return match?.[1].trim();
    };
    const city = valueAfterLabel("city");
    const country = valueAfterLabel("country");
    if (city) clues.city = city;
    if (country) clues.country = country;
    const age =
      twinText.match(/\bage\s*:\s*(\d{2,3})\b/i) ??
      twinText.match(
        /\b(?:your twin is|they(?:'re| are))\s+(\d{2,3})\s+years?\s+old\b/i,
      );
    if (age && Number(age[1]) >= 18 && Number(age[1]) <= 110)
      clues.age = Number(age[1]);
    const sign = twinText.match(
      new RegExp(`(?:star sign|zodiac|sign)\\s*:\\s*(${signNames})\\b`, "i"),
    );
    if (sign)
      clues.starSign =
        sign[1][0].toUpperCase() + sign[1].slice(1).toLowerCase();
    const joined = twinText.match(
      /\b(?:joined(?:\s+spotify)?|on spotify since)\s*:?\s*(?:in\s+)?(20\d{2})\b/i,
    );
    if (joined && Number(joined[1]) >= 2006 && Number(joined[1]) <= 2026)
      clues.joinedYear = Number(joined[1]);
    const time = valueAfterLabel("(?:listening time|listens most|time of day)");
    if (
      time &&
      /^(?:early morning|morning|afternoon|evening|night|late night)$/i.test(
        time,
      )
    )
      clues.listeningTime = time.toLowerCase();
    const song = valueAfterLabel(
      "(?:gift(?:ed)? song|song from your twin|twin song)",
    );
    if (song) clues.song = song;
    if (Object.keys(clues).length) suggestions.twinClues = clues;
  }

  return suggestions;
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
        "Image reading took too long. Try a clearer crop, or enter your details manually.",
      ),
    );
  }, 120_000);

  try {
    const recognition = (async () => {
      worker = await createWorker("eng", 1, {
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
      });
      if (stopped) {
        await worker.terminate();
        throw new DOMException("Image reading cancelled.", "AbortError");
      }
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const result = await worker.recognize(file);
      if (stopped)
        throw new DOMException("Image reading cancelled.", "AbortError");
      const text = result.data.text.trim();
      if (!text)
        throw new Error(
          "No readable text found. Try a clearer screenshot, or enter your details manually.",
        );
      onProgress?.(100);
      return { text, suggestions: parseWrappedText(text) };
    })();
    return await Promise.race([recognition, stop]);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
    stopped = true;
    await worker?.terminate();
  }
}
