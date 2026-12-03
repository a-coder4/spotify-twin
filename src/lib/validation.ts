import { z } from "zod";

const shortText = (max: number) => z.string().trim().max(max);
const optionalNumber = (min: number, max: number) =>
  z.number().int().min(min).max(max).nullable();
const musicList = z
  .array(shortText(120).min(1))
  .max(5)
  .transform((items) => [
    ...new Map(
      items.map((item) => [item.toLocaleLowerCase("en"), item]),
    ).values(),
  ]);
export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z
    .string()
    .min(10, "Use a password with at least 10 characters.")
    .max(128),
  name: shortText(50).min(2, "Enter a name with at least 2 characters."),
});
export const loginSchema = registerSchema.pick({ email: true, password: true });
export const profileSchema = z
  .object({
    name: shortText(50).min(2),
    city: shortText(80),
    country: shortText(80),
    age: optionalNumber(18, 110),
    starSign: shortText(30),
    listeningTime: shortText(40),
    joinedYear: optionalNumber(2006, 2026),
    bio: shortText(280),
    topArtists: musicList,
    topSongs: musicList,
    genres: musicList,
    minutes: optionalNumber(0, 527040),
    spotifyUrl: shortText(300).refine(
      (value) =>
        !value ||
        /^https:\/\/open\.spotify\.com\/user\/[A-Za-z0-9._~%-]+(?:\?[^\s]*)?$/.test(
          value,
        ),
      "Use an https://open.spotify.com/user/ profile link.",
    ),
    instagram: shortText(30).regex(
      /^@?[A-Za-z0-9._]*$/,
      "Use an Instagram username, without a link.",
    ),
    shareContact: z.boolean(),
    discoverable: z.boolean(),
    twinClues: z.object({
      city: shortText(80),
      country: shortText(80),
      age: optionalNumber(18, 110),
      starSign: shortText(30),
      listeningTime: shortText(40),
      joinedYear: optionalNumber(2006, 2026),
      song: shortText(120),
    }),
  })
  .superRefine((value, context) => {
    if (value.discoverable && value.age === null)
      context.addIssue({
        code: "custom",
        path: ["age"],
        message: "Enter your age (18+) before joining the search.",
      });
    if (
      value.discoverable &&
      !value.topArtists.length &&
      !value.twinClues.city &&
      !value.twinClues.song
    )
      context.addIssue({
        code: "custom",
        path: ["topArtists"],
        message:
          "Add a top artist, your twin’s city, or their song to find matches.",
      });
  });
