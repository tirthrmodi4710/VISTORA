import { cacheLife } from "next/cache";
import { tmdbFetch } from "./tmdb-fetch";

export type Movie = {
  id: number;
  title: string;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  rating: number | null;
  language: string;
  releaseDate: string;
};

export type Catalogue = { sample: boolean; trending: Movie[]; nowShowing: Movie[]; upcoming: Movie[] };

type TmdbMovie = {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  original_language: string;
  release_date?: string;
};

const languageName = new Intl.DisplayNames(["en"], { type: "language" });

const image = (size: string, file: string | null) => (file ? `https://image.tmdb.org/t/p/${size}${file}` : null);

/** Returns null when TMDB has no such item. */
async function request<T>(path: string, key: string): Promise<T | null> {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  // TMDB issues a short API key and a long access token; accept either.
  const token = key.length > 40;
  if (!token) url.searchParams.set("api_key", key);
  const res = await tmdbFetch(url, token ? { Authorization: `Bearer ${key}` } : {});
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TMDB replied ${res.status}`);
  return (await res.json()) as T;
}

const toMovie = (m: TmdbMovie): Movie => ({
  id: m.id,
  title: m.title,
  overview: m.overview,
  poster: image("w500", m.poster_path),
  backdrop: image("w1280", m.backdrop_path),
  rating: m.vote_average || null,
  language: languageName.of(m.original_language) ?? m.original_language,
  releaseDate: m.release_date ?? "",
});

async function tmdb(path: string, key: string): Promise<Movie[]> {
  const data = await request<{ results: TmdbMovie[] }>(path, key);
  return data?.results.map(toMovie) ?? [];
}

export async function getCatalogue(): Promise<Catalogue> {
  "use cache";
  const key = process.env.TMDB_API_KEY;
  if (key) {
    try {
      const [trending, nowShowing, upcoming] = await Promise.all([
        tmdb("/trending/movie/week", key),
        tmdb("/movie/now_playing?region=IN", key),
        tmdb("/movie/upcoming?region=IN", key),
      ]);
      const today = new Date().toISOString().slice(0, 10);
      cacheLife("hours");
      return {
        sample: false,
        trending: trending.slice(0, 6),
        nowShowing,
        upcoming: upcoming.filter((m) => m.releaseDate > today),
      };
    } catch (error) {
      console.error("Could not load movies:", error);
    }
  }
  cacheLife("minutes");
  return sampleCatalogue();
}

/** Invented films, used only until a TMDB key is set. */
function sampleCatalogue(): Catalogue {
  const make = (id: number, title: string, language: string, overview: string, releaseDate = ""): Movie => ({
    id, title, language, overview, releaseDate, poster: null, backdrop: null, rating: null,
  });
  const nowShowing = [
    make(1, "The Last Lantern", "Hindi", "A lighthouse keeper's daughter follows a signal nobody else can see."),
    make(2, "Orbit of Us", "English", "Two engineers on a failing station have one orbit left to get home."),
    make(3, "Monsoon Letters", "Gujarati", "A postman delivers forty-year-old letters during the first rains."),
    make(4, "Iron Harbour", "Tamil", "A dock worker takes on the syndicate that owns his city."),
    make(5, "Paper Kingdom", "Hindi", "A forger is hired to write a history that never happened."),
    make(6, "Midnight Raga", "English", "A retired singer gets one more night on the stage."),
  ];
  const upcoming = [
    make(7, "Sand and Signal", "Hindi", "A desert rescue with a radio and six hours of light."),
    make(8, "The Glass Orchard", "English", "A botanist finds a garden that remembers."),
    make(9, "Kite Season", "Gujarati", "Two rooftops, one rivalry, one festival."),
    make(10, "Northbound", "Telugu", "A night train and a passenger with no ticket."),
  ];
  return { sample: true, trending: nowShowing.slice(0, 4), nowShowing, upcoming };
}

export type MovieDetails = Movie & {
  runtime: number | null;
  genres: string[];
  cast: { name: string; role: string; photo: string | null }[];
  director: string | null;
  released: boolean;
};

type TmdbDetails = TmdbMovie & {
  runtime: number | null;
  genres: { name: string }[];
  credits: {
    cast: { name: string; character: string; profile_path: string | null }[];
    crew: { name: string; job: string }[];
  };
};

export async function getMovie(id: number): Promise<MovieDetails | null> {
  "use cache";
  cacheLife("hours");
  const key = process.env.TMDB_API_KEY;
  if (!key) {
    const { nowShowing, upcoming } = sampleCatalogue();
    const found = [...nowShowing, ...upcoming].find((m) => m.id === id);
    return found
      ? { ...found, runtime: null, genres: [], cast: [], director: null, released: nowShowing.includes(found) }
      : null;
  }
  const m = await request<TmdbDetails>(`/movie/${id}?append_to_response=credits`, key);
  if (!m) return null;
  return {
    ...toMovie(m),
    runtime: m.runtime || null,
    genres: m.genres.map((g) => g.name),
    cast: m.credits.cast.slice(0, 8).map((c) => ({ name: c.name, role: c.character, photo: image("w185", c.profile_path) })),
    director: m.credits.crew.find((c) => c.job === "Director")?.name ?? null,
    released: !!m.release_date && m.release_date <= new Date().toISOString().slice(0, 10),
  };
}
