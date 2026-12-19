import type { DiscoverTitle } from "./types";

export interface Brief {
  id: string;
  section: string;
  title: string;
  body: string;
  source: string;
  url: string;
  note?: string;
  // Show a separate notice, never silently rewrite a published story.
  correction?: { date: string; text: string };
  startsAt?: string;
  entertainment?: DiscoverTitle;
}

export interface Edition {
  date: string;
  label: string;
  intro: string;
  stories: readonly [Brief, ...Brief[]];
}

// Newest first. Freeze the copy, order and source URLs independently of the rolling feed.
// The November retrospective uses the reviewed November 26 catalog, not a claimed past delivery.
export const editions: readonly Edition[] = [
  {
    date: "2026-12-19",
    label: "Weekend edition",
    intro: "A home opener, a question worth asking about AI, and a four-part harmony you can conduct with one finger.",
    stories: [
      {
        id: "tech-app-state", section: "In Ruston",
        title: "Double overtime on the road. Now the Bulldogs come home.",
        body: "Louisiana Tech edged Troy 73–70 in two overtimes on Wednesday. Next up is App State, the first Sun Belt opponent to visit the Thomas Assembly Center this season. Tipoff is Saturday, December 19 at 3 p.m. Central. Tech lists ESPN+ and the LA Tech Sports Network for anyone following from home.",
        note: "Going in person? Check admission and student ticket rules first. The preview doesn’t confirm a price.",
        startsAt: "2026-12-19T15:00:00-06:00",
        source: "LA Tech Athletics", url: "https://latechsports.com/news/2026/12/18/mens-basketball-preview-la-tech-vs-app-state",
      },
      {
        id: "nairobi", section: "World & policy",
        title: "Who gets a say in the rules for AI?",
        body: "More than 8,000 people joined the UN’s Internet Governance Forum in Nairobi and online. The meeting closed December 18 with recommendations on digital policy and rights. Governments can use them when writing rules. The recommendations themselves don’t give anyone a new legal right.",
        note: "One test for the next proposal you hear about: if a system gets a decision wrong, who can overturn it?",
        source: "United Nations", url: "https://www.un.org/sustainabledevelopment/blog/2026/12/internet-governance-forum-closes-nairobi/",
      },
      {
        id: "firefox", section: "Security",
        title: "A browser update hiding in the fine print",
        body: "The code Firefox uses to lay out lists and counters could refer to an invalid location in memory. Mozilla rated the bug high impact and shipped a fix in Firefox 162.0.1 on December 15. Even the little numbers beside a list are handled by code that needs to get memory right.",
        note: "On desktop, Help → About Firefox shows the installed version and checks for updates.",
        source: "Mozilla advisory", url: "https://www.mozilla.org/en-US/security/advisories/mfsa2026-142/",
      },
      {
        id: "campus", section: "Campus calendar",
        title: "Two dates to put on either side of break",
        body: "Louisiana Tech marks Monday, December 21 as the start of its Christmas closure. Classes resume Monday, January 4 at 8 a.m. If you’re making a trip to campus in between, check the individual building’s hours first.",
        source: "Louisiana Tech", url: "https://www.latech.edu/academics/",
      },
      {
        id: "winter-sale", section: "Games",
        title: "The Steam sale can wait until after Christmas",
        body: "Valve’s Winter Sale runs December 17 through January 4. That leaves time to compare wishlists with friends before buying anything.",
        note: "My proposed rule: if nobody can name a night to play it, the game stays on the wishlist. The backlog has enough tenants.",
        source: "Valve", url: "https://partner.steamgames.com/doc/marketing/upcoming_events",
      },
      {
        id: "keep-talking", section: "Game night",
        title: "One player sees the puzzle. Everyone else has the manual.",
        body: "Keep Talking and Nobody Explodes puts one person in front of a fictional bomb while the rest work from a free manual. Voice chat is enough. Leave screen sharing off and see how quickly the group invents its own names for unfamiliar symbols.",
        note: "Try swapping the person in the hot seat after every round.",
        entertainment: { title: "Keep Talking and Nobody Explodes", media: "game", platform: "PC", release: "Released · cooperative puzzle game" },
        source: "Steel Crate Games", url: "https://keeptalkinggame.com/",
      },
      {
        id: "moon", section: "After dark",
        title: "The longest night has a bright follow-up",
        body: "December 21 brings the Northern Hemisphere’s longest night. Two nights later, on December 23, the full Moon comes near the closest part of its orbit. That pairing is what people mean by a supermoon.",
        note: "Pick a spot with a clear view of the horizon. Try framing the Moon between two familiar buildings.",
        source: "NASA", url: "https://science.nasa.gov/solar-system/skywatching/whats-up-december-2026-skywatching-tips-from-nasa/",
      },
      {
        id: "blob-opera", section: "Wildcard",
        title: "Give four blobs a Christmas gig",
        body: "David Li’s Blob Opera uses a model trained on four opera singers. Drag a singer up to change pitch, then move it forward or back to change the vowel. The other three voices harmonize with you.",
        note: "Your challenge: play the first few notes of a carol and see if a friend can name it before you start laughing.",
        source: "Google Arts & Culture", url: "https://artsandculture.google.com/experiment/blob-opera/AAHWrq360NcGbw",
      },
    ],
  },
  {
    date: "2026-11-26",
    label: "From the files",
    intro: "A retrospective assembled from the November 26 source checks. Four stories about what people are trying to build, study and preserve.",
    stories: [
      {
        id: "ladybird", section: "Technology",
        title: "What it takes to build a browser from scratch",
        body: "Ars Technica tried an early version of Ladybird on Linux and macOS. The interesting part lies below the tabs. Ladybird has its own engine for turning web code into a page, so every site it loads becomes a test of whether two teams interpret the same web standards alike.",
        source: "Ars Technica", url: "https://arstechnica.com/gadgets/2026/11/ladybirds-new-alpha-shows-theres-life-beyond-chromium/",
      },
      {
        id: "academy", section: "Louisiana",
        title: "A space academy in New Orleans?",
        body: "Louisiana was making a case for a federal space academy in New Orleans. The Illuminator examined the bid and the political obstacles it faced. A proposed site was still a long way from an approved school.",
        source: "Louisiana Illuminator", url: "https://lailluminator.com/2026/11/25/space-academy/",
      },
      {
        id: "orbit", section: "Science",
        title: "A day in the orbital lab",
        body: "While awaiting a supply delivery, the space station crew worked on ultrasound and cardiovascular research alongside life-support maintenance. NASA’s November 25 log gives a rare look at the routine jobs between launches.",
        source: "NASA", url: "https://www.nasa.gov/blogs/spacestation/2026/11/25/crew-works-biomedical-research-day-before-thanksgiving-space-delivery/",
      },
      {
        id: "bass", section: "Wildcard",
        title: "The catch that becomes a data point",
        body: "Researchers studying Louisiana’s striped bass asked anglers for samples and details of their catches. The reporting connects the decline to warming water and a shrinking supply of suitable habitat.",
        source: "Louisiana Illuminator", url: "https://lailluminator.com/2026/11/25/striped-bass/",
      },
    ],
  },
];

const central = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
});

export function editionDay(now: number) {
  const parts = central.formatToParts(now);
  return ["year", "month", "day"].map(type => parts.find(p => p.type === type)!.value).join("-");
}

export function publishedEditions(now: number) {
  const today = editionDay(now);
  return editions.filter(issue => issue.date <= today);
}

export const editionHref = (date: string) => `/discover?issue=${date}`;

export function editionHighlight(now: number) {
  const day = editionDay(now);
  const issue = editions.find(paper => paper.date === day);
  const story = issue?.stories.find(item => !item.startsAt || Date.parse(item.startsAt) > now);
  return issue && story ? { href: editionHref(day), title: story.title, count: issue.stories.length } : null;
}
