export const STAR_SIGNS = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
] as const;
export const LISTENING_TIMES = [
  "early morning",
  "morning",
  "afternoon",
  "evening",
  "night",
  "late night",
] as const;
export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Everything Wrapped's three Audio Twin screens say about the other person. */
export interface TwinClues {
  city: string;
  country: string;
  age: number | null;
  starSign: string;
  listeningTime: string;
  /** 1 to 12. */
  joinedMonth: number | null;
  joinedYear: number | null;
  /** "From your twin's library": a song, who it is by, and how often they played it. */
  song: string;
  songArtist: string;
  songPlays: number | null;
  /** The wording of the "How we're connected" screen. */
  connection: string;
}

export interface Profile {
  id: string;
  name: string;
  city: string;
  country: string;
  age: number | null;
  starSign: string;
  listeningTime: string;
  joinedMonth: number | null;
  joinedYear: number | null;
  spotifyUrl: string;
  twinClues: TwinClues;
  createdAt: string;
  updatedAt: string;
}

export type ProfileInput = Omit<Profile, "id" | "createdAt" | "updatedAt">;
export type PublicProfile = Pick<
  Profile,
  "id" | "name" | "city" | "country" | "spotifyUrl"
>;
/** What a possible twin's own cards say about their twin, shown so you can tell whether that is you. */
export type TwinCardDetails = Pick<
  TwinClues,
  "song" | "songArtist" | "songPlays" | "connection"
>;
export interface TwinMatch {
  profile: PublicProfile;
  /** Share of the compared clue weight that agrees, 0 to 100. */
  score: number;
  /** Distinct clue categories agreeing; never double-counts reciprocal facts. */
  matched: number;
  cluesCompared: number;
  /** Enough clues agree, with little enough contradicting them, to call this a possible twin. */
  isTwin: boolean;
  /**
   * Three clues agree in one direction and the two countries allow a pairing.
   * True of every possible twin; without `isTwin`, a close fit that falls short.
   */
  closeFit: boolean;
  /** Both listeners entered a "How we're connected" card and the two say the same thing. */
  sameConnection: boolean;
  evidence: string[];
  /** Only sent for possible twins. */
  theirCard: TwinCardDetails | null;
  contact?: {
    state: "none" | "requested" | "incoming" | "connected" | "closed";
    email?: string;
  };
}
/**
 * The email a listener left, and where their "your twin joined" message stands.
 * Only ever sent back to the listener it belongs to.
 */
export interface TwinAlert {
  email: string;
  /** `failed` means the address refused the message. */
  state: "waiting" | "sent" | "failed";
}
export interface TwinSearch {
  twins: TwinMatch[];
  near: TwinMatch[];
  /** Other listeners currently in the search. */
  listeners: number;
  alert: TwinAlert | null;
  emailReady: boolean;
  emailVerified: boolean;
}

export const emptyTwinClues: TwinClues = {
  city: "",
  country: "",
  age: null,
  starSign: "",
  listeningTime: "",
  joinedMonth: null,
  joinedYear: null,
  song: "",
  songArtist: "",
  songPlays: null,
  connection: "",
};
export const emptyProfile: ProfileInput = {
  name: "",
  city: "",
  country: "",
  age: null,
  starSign: "",
  listeningTime: "",
  joinedMonth: null,
  joinedYear: null,
  spotifyUrl: "",
  twinClues: { ...emptyTwinClues },
};
