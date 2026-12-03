import { z } from "zod";
import { findCountry } from "./countries";
import { STAR_SIGNS } from "./types";

const shortText = (max: number) => z.string().trim().max(max);
const optionalNumber = (min: number, max: number) =>
  z.number().int().min(min).max(max).nullable();
/** Blank, or a country from the list; saved under its listed name however it was written. */
const country = shortText(80)
  .refine(
    (value) => !value || !!findCountry(value),
    "Choose a country from the list.",
  )
  .transform((value) => findCountry(value) ?? "");

const typedEmail = z.string().trim().toLowerCase().max(254);
const emailAddress = z.email("Enter an email address like name@example.com.");

/**
 * Everything the one-page form submits. `consent` is checked, then dropped, and
 * the email is kept apart from the answers other listeners are compared with.
 */
export const profileSchema = z
  .object({
    name: shortText(50),
    city: shortText(80),
    country,
    age: z
      .number("Enter your age.")
      .int()
      .min(18, "You need to be 18 or older to join the search.")
      .max(110),
    starSign: z.enum(STAR_SIGNS, "Choose your star sign."),
    listeningTime: shortText(40),
    joinedMonth: optionalNumber(1, 12),
    joinedYear: optionalNumber(2006, 2026),
    spotifyUrl: shortText(300).refine(
      (value) =>
        !value ||
        /^https:\/\/open\.spotify\.com\/user\/[A-Za-z0-9._~%-]+(?:\?[^\s]*)?$/.test(
          value,
        ),
      "Use an https://open.spotify.com/user/ profile link.",
    ),
    // Whatever the cards say goes in as it is; a twin's age is not ours to refuse.
    twinClues: z.object({
      city: shortText(80),
      country,
      age: optionalNumber(13, 110),
      // Searches look listeners up by this, so it has to be one of the twelve.
      starSign: shortText(30).refine(
        (value) => !value || (STAR_SIGNS as readonly string[]).includes(value),
        "Choose your twin’s star sign from the list.",
      ),
      listeningTime: shortText(40),
      joinedMonth: optionalNumber(1, 12),
      joinedYear: optionalNumber(2006, 2026),
      song: shortText(120),
      songArtist: shortText(120),
      songPlays: optionalNumber(1, 1_000_000),
      connection: shortText(600),
    }),
    // Optional, and private: for one alert, and for getting back in later.
    email: typedEmail
      .refine(
        (value) => !value || emailAddress.safeParse(value).success,
        "Enter an email address like name@example.com, or leave it blank.",
      )
      .default(""),
    consent: z.literal(
      true,
      "Confirm you’re 18 or older and happy to be shown to your matches.",
    ),
  })
  .transform(({ consent, email, ...profile }) => {
    void consent;
    return { profile, email };
  });

export const emailSchema = z.object({ email: typedEmail.pipe(emailAddress) });
