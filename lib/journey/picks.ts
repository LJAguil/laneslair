import { weekStart } from "@/lib/habits";
import { categories, finished, key, progress, type Category, type Library } from "./model";
import type { Reading } from "@/lib/discover/reactions";

export type Company = "any" | "friends" | "date";
type Idea = [Category, string, string, number, string, string?, Company?, string?];
const ideas: Idea[] = [
  [
    "movie",
    "Perfect Days",
    "Slice of life",
    130,
    "Pay attention to how the same drive feels different each morning.",
    "Wim Wenders",
    "date",
  ],
  [
    "movie",
    "The Red Balloon",
    "Fantasy",
    35,
    "Watch how the streets become a playground without much dialogue.",
    "Albert Lamorisse",
  ],
  [
    "movie",
    "Hunt for the Wilderpeople",
    "Comedy",
    105,
    "Give everyone a vote on the best improvised survival plan.",
    "Taika Waititi",
    "friends",
  ],
  [
    "movie",
    "After Yang",
    "Science fiction",
    100,
    "Which little moments would you save if you could only keep ten?",
    "Kogonada",
    "date",
  ],
  [
    "book",
    "A Psalm for the Wild-Built",
    "Science fiction",
    15,
    "Start with a chapter about a tea monk and a robot.",
    "Becky Chambers",
  ],
  [
    "book",
    "The Summer Book",
    "Literary fiction",
    15,
    "Read a short island episode outside.",
    "Tove Jansson",
    "any",
    "summer",
  ],
  [
    "book",
    "Invisible Cities",
    "Fantasy",
    10,
    "Read one city and sketch its street map from memory.",
    "Italo Calvino",
  ],
  ["song", "An Ending (Ascent)", "Ambient", 5, "Try it against the view from your window.", "Brian Eno"],
  ["song", "Khala My Friend", "Zamrock", 5, "Follow the guitar as it answers the vocal.", "Amanaz"],
  [
    "song",
    "People Everywhere (Still Alive)",
    "Funk",
    5,
    "Start with the bass and see where the rhythm takes you.",
    "Khruangbin",
  ],
  [
    "album",
    "Promises",
    "Jazz",
    50,
    "Listen for the phrase that keeps coming back.",
    "Floating Points, Pharoah Sanders & the London Symphony Orchestra",
  ],
  ["album", "The Universe Smiles Upon You", "Funk", 45, "Pick a track to soundtrack a late drive.", "Khruangbin"],
  ["artist", "Hailu Mergia", "Jazz", 10, "Start with one keyboard track and follow its pulse."],
  ["artist", "Ichiko Aoba", "Folk", 10, "Try a live performance with just guitar and voice."],
  ["tv", "Detectorists", "Comedy", 30, "Start season one with a quiet treasure hunt.", undefined, "date"],
  ["tv", "Scavengers Reign", "Science fiction", 30, "Try an episode and spot a strange ecosystem."],
  ["anime", "Keep Your Hands Off Eizouken!", "Animation", 25, "See a sketchbook become a whole world."],
  ["anime", "Mushishi", "Fantasy", 25, "Try a single self-contained story on a rainy night."],
  ["game", "A Short Hike", "Exploration", 20, "Take a detour before climbing the peak."],
  ["game", "Baba Is You", "Puzzle", 15, "Try turning one rule into a tool."],
  ["game", "Overcooked! 2", "Co-op", 20, "Swap kitchen stations every round.", undefined, "friends"],
  [
    "recipe",
    "Orange and rosemary hot chocolate",
    "Cooking",
    15,
    "Warm the milk with a little zest and one sprig.",
    undefined,
    "date",
    "winter",
  ],
  [
    "recipe",
    "Crispy rice with scallion eggs",
    "Cooking",
    25,
    "Let the rice get a golden crust before you add the eggs.",
  ],
  [
    "recipe",
    "Watermelon, feta and mint salad",
    "Cooking",
    15,
    "Try a splash of lime and eat outside.",
    undefined,
    "friends",
    "summer",
  ],
  ["documentary", "The Last Repair Shop", "Music", 45, "Follow the people keeping school instruments alive."],
  [
    "documentary",
    "My Octopus Teacher",
    "Nature",
    90,
    "Notice how the same patch of sea changes.",
    undefined,
    "date",
  ],
  [
    "hobby",
    "Cyanotype-style leaf drawings",
    "Art",
    15,
    "Trace overlapping leaf shadows on blue paper in white pencil.",
    undefined,
    "any",
    "spring",
  ],
  [
    "hobby",
    "A field guide to neighborhood sounds",
    "Field recording",
    10,
    "Make a map with sounds instead of street names.",
  ],
  [
    "hobby",
    "One-line portraits",
    "Art",
    10,
    "Draw each other without lifting the pen. Trade portraits.",
    undefined,
    "date",
  ],
  [
    "event",
    "A community theater matinee",
    "Theater",
    150,
    "Check the local calendar for a show neither of you knows.",
    undefined,
    "date",
  ],
  [
    "event",
    "An open mic night",
    "Music",
    90,
    "Invite someone to pick a performer to look up afterward.",
    undefined,
    "friends",
  ],
  [
    "place",
    "A garden you’ve never visited",
    "Nature",
    45,
    "Pick a new public garden and photograph one tiny detail.",
    undefined,
    "date",
    "spring",
  ],
  [
    "place",
    "A secondhand bookshop detour",
    "Books",
    30,
    "Choose a shop you haven’t visited. Find a surprising dedication.",
    undefined,
    "date",
    "autumn",
  ],
  [
    "social",
    "The three-song listening club",
    "Music",
    20,
    "Each friend brings a track nobody else knows. Swap stories.",
    undefined,
    "friends",
  ],
  [
    "social",
    "A soup swap",
    "Cooking",
    60,
    "Invite friends to bring a pot, then trade leftovers.",
    undefined,
    "friends",
    "winter",
  ],
  [
    "social",
    "Golden-hour photo bingo",
    "Photography",
    30,
    "Make a list of five colors and split into pairs.",
    undefined,
    "friends",
    "autumn",
  ],
  [
    "social",
    "A postcard to next January",
    "Writing",
    20,
    "Write down a tiny tradition to try again together next year.",
    undefined,
    "date",
    "winter",
  ],
];
export const catalog = ideas.map(
  ([category, title, genre, minutes, prompt, creator = "", company = "any", season]) => ({
    id: "pick-" + category + "-" + key(title).replace(/[^a-z0-9]+/g, "-"),
    category,
    title,
    genre,
    minutes,
    prompt,
    creator,
    company,
    season,
  }),
);
export type PickIdea = (typeof catalog)[number];
// An editorial thread rotates weekly. Previously enjoyed wildcard genres can
// reappear, but novelty remains the stronger signal.
export function curiosity(lib: Library, week: number) {
  const trail = lib.notes.filter((n) => n.id.startsWith("week-")).map((n) => n.body);
  const shared = catalog.filter(
    (p) =>
      trail.includes(p.id) &&
      lib.entries.some((e) => key(e.title) === key(p.title) && (e.favorite || (e.rating ?? 0) >= 4)),
  );
  const threads = [
    ["Nature", "Field recording", "Exploration"],
    ["Jazz", "Music", "Ambient", "Funk"],
    ["Art", "Animation", "Photography", "Writing"],
    ["Cooking", "Co-op", "Comedy"],
    ["Science fiction", "Fantasy", "Puzzle"],
  ];
  const thread = threads[Math.abs(week) % threads.length];
  return new Set([...thread, ...shared.map((p) => p.genre)]);
}
const sections: Partial<Record<Category, string[]>> = {
  movie: ["Film", "Movies"],
  documentary: ["Film", "Space"],
  game: ["Gaming", "Games", "Game night"],
  event: ["In Ruston", "Local"],
  place: ["In Ruston", "Local"],
  anime: ["Film"],
  tv: ["Film"],
};
export function recommendations(
  lib: Library,
  today: string,
  options: {
    minutes?: number;
    company?: Company;
    category?: string;
    readings?: Reading[];
    wild?: boolean;
    offset?: number;
  } = {},
) {
  const monday = weekStart(today);
  const week = Math.floor(Date.parse(monday) / 604800000);
  const interests = curiosity(lib, week);
  const season = ["winter", "spring", "summer", "autumn"][Math.floor((Number(today.slice(5, 7)) % 12) / 3)];
  const history = finished(lib.entries, "", today);
  const goals = progress(lib, Number(today.slice(0, 4)), today).filter((g) => !g.archived && g.next && !g.tag);
  const hidden = new Set(lib.notes.filter((n) => n.body === "hide").map((n) => n.id));
  const scored = catalog
    .flatMap((idea, i) => {
      const { category, genre, creator } = idea;
      if (
        !options.wild &&
        ((options.minutes && idea.minutes > options.minutes) ||
          (options.company && options.company !== "any" && options.company !== idea.company) ||
          (options.category && category !== options.category))
      )
        return [];
      const related = history.filter((e) => e.category === category);
      const sameGenre = (e: (typeof history)[number]) =>
        key(e.genre) === key(genre) || e.tags.includes(key(genre));
      const similar = history.filter(sameGenre);
      const liked = similar.find((e) => e.favorite || (e.rating ?? 0) >= 4);
      const lovedCreator =
        creator && history.some((e) => (e.favorite || (e.rating ?? 0) >= 4) && key(e.creator) === key(creator));
      const vote = (options.readings || []).filter((r) => sections[category]?.includes(r.section));
      const reasons: string[] = [];
      let score = 0;
      if (idea.season === season) {
        score += 3;
        reasons.push("A " + season + " idea");
      }
      if (goals.some((g) => g.category === category)) {
        score += 2;
        reasons.push("Fits your " + categories[category].toLowerCase() + " goal");
      }
      if (lovedCreator) {
        score += 6;
        reasons.push("Another pick from a creator you enjoyed");
      }
      if (liked) {
        score += 4;
        reasons.push("You liked " + liked.title + " · " + genre);
      }
      if (similar.some((e) => e.rating && e.rating <= 2)) score -= 4;
      if (history.some((e) => (e.favorite || (e.rating ?? 0) >= 4) && key(e.thoughts).includes(key(genre)))) {
        score++;
        reasons.push(genre + " came up in a positive review");
      }
      if (lib.entries.some((e) => e.status === "planned" && sameGenre(e))) {
        score += 2;
        reasons.push("Shares a genre with your backlog");
      }
      if (vote.some((v) => v.saved || v.reaction === "more")) {
        score += 2;
        reasons.push("Connected to your Discover interests");
      }
      if (vote.some((v) => v.reaction === "less")) score -= 5;
      if (options.wild) {
        score = -(similar.length * 4 + related.length);
        reasons.length = 0;
        reasons.push(
          similar.length ? "A different angle on " + genre : "A genre outside your logged history · " + genre,
        );
        if (interests.has(genre)) {
          score += 0.5;
          reasons.push("This week’s curiosity · " + genre);
        }
        if (lib.notes.some((n) => n.id.startsWith("week-") && n.id !== "week-" + monday && n.body === idea.id))
          score -= 20;
      }
      if (!reasons.length)
        reasons.push(
          related.length
            ? "Another way into " + categories[category].toLowerCase()
            : "A corner of the library you haven’t logged yet",
        );
      const tie = (i - (week % catalog.length) + catalog.length) % catalog.length;
      return [{ ...idea, score, reasons, tie }];
    })
    .sort((a, b) => b.score - a.score || a.tie - b.tie);
  const available = scored.filter(
    (p) =>
      !hidden.has(p.id) &&
      !lib.entries.some(
        (e) =>
          ((e.category === p.category || e.extra.includes(p.category)) && key(e.title) === key(p.title)) ||
          (p.category === "artist" && key(e.creator) === key(p.title)),
      ),
  );
  const offset = (options.offset ?? 0) % Math.max(1, available.length);
  return [...available.slice(offset), ...available.slice(0, offset)];
}
