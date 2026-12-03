export interface TwinClues {
  city: string;
  country: string;
  age: number | null;
  starSign: string;
  listeningTime: string;
  joinedYear: number | null;
  song: string;
}

export interface Profile {
  id: string;
  name: string;
  city: string;
  country: string;
  age: number | null;
  starSign: string;
  listeningTime: string;
  joinedYear: number | null;
  bio: string;
  topArtists: string[];
  topSongs: string[];
  genres: string[];
  minutes: number | null;
  spotifyUrl: string;
  instagram: string;
  shareContact: boolean;
  discoverable: boolean;
  twinClues: TwinClues;
  createdAt: string;
  updatedAt: string;
}

export type ProfileInput = Omit<Profile, "id" | "createdAt" | "updatedAt">;
export type PublicProfile = Pick<
  Profile,
  | "id"
  | "name"
  | "city"
  | "country"
  | "bio"
  | "topArtists"
  | "topSongs"
  | "genres"
  | "spotifyUrl"
  | "instagram"
>;
export interface User {
  id: string;
  email: string;
}
export interface Upload {
  id: string;
  name: string;
  url: string;
  size: number;
  createdAt: string;
}
export interface TwinMatch {
  profile: PublicProfile;
  score: number;
  tasteScore: number;
  clueScore: number;
  tasteAvailable: boolean;
  cluesCompared: number;
  sharedArtists: string[];
  sharedSongs: string[];
  sharedGenres: string[];
  evidence: string[];
}

export const emptyTwinClues: TwinClues = {
  city: "",
  country: "",
  age: null,
  starSign: "",
  listeningTime: "",
  joinedYear: null,
  song: "",
};
export const emptyProfile: ProfileInput = {
  name: "",
  city: "",
  country: "",
  age: null,
  starSign: "",
  listeningTime: "",
  joinedYear: null,
  bio: "",
  topArtists: [],
  topSongs: [],
  genres: [],
  minutes: null,
  spotifyUrl: "",
  instagram: "",
  shareContact: false,
  discoverable: false,
  twinClues: { ...emptyTwinClues },
};
