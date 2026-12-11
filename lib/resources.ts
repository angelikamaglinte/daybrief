// Starter shortcuts for the Resources page. Added once when you press "Add starter links";
// edit or delete any of them after.
export const RESOURCE_CATEGORIES = ["French learning", "Developer Hub", "Learning Hub", "Startup apps"] as const;

export const STARTER_RESOURCES: { category: string; title: string; url: string; note?: string }[] = [
  { category: "French learning", title: "Duolingo", url: "https://www.duolingo.com/" },
  { category: "French learning", title: "TV5MONDE Apprendre", url: "https://apprendre.tv5monde.com/", note: "Lessons from videos, A1 to C1" },
  { category: "French learning", title: "RFI Français facile", url: "https://francaisfacile.rfi.fr/" },
  { category: "French learning", title: "WordReference", url: "https://www.wordreference.com/fren/", note: "French–English dictionary" },
  { category: "French learning", title: "Reverso Context", url: "https://context.reverso.net/translation/french-english/", note: "Words in real sentences" },

  { category: "Developer Hub", title: "Vercel", url: "https://vercel.com/dashboard" },
  { category: "Developer Hub", title: "GitHub", url: "https://github.com/" },
  { category: "Developer Hub", title: "Neon", url: "https://console.neon.tech/" },
  { category: "Developer Hub", title: "Supabase", url: "https://supabase.com/dashboard" },
  { category: "Developer Hub", title: "Google Cloud Console", url: "https://console.cloud.google.com/" },
  { category: "Developer Hub", title: "RapidAPI", url: "https://rapidapi.com/developer/apps", note: "JSearch key" },

  { category: "Learning Hub", title: "Notion", url: "https://www.notion.so/" },
  { category: "Learning Hub", title: "AlgoMaster", url: "https://algomaster.io/" },
  { category: "Learning Hub", title: "NeetCode", url: "https://neetcode.io/" },
  { category: "Learning Hub", title: "LeetCode", url: "https://leetcode.com/" },
  { category: "Learning Hub", title: "Dev.java", url: "https://dev.java/learn/", note: "Official Java tutorials" },

  { category: "Startup apps", title: "DayBrief", url: "https://daybrief-omega.vercel.app/", note: "This app" },
  { category: "Startup apps", title: "Job Seeker", url: "https://job-seeker-five-ebon.vercel.app/" },
  { category: "Startup apps", title: "Budget Flow", url: "https://budgetflowapp-ruby.vercel.app/" },
];

/** "vercel.com" from "https://www.vercel.com/dashboard". */
export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Order categories: the starter ones first, in their usual order, then the rest A–Z. */
export function sortCategories(names: string[]) {
  const rank = (n: string) => {
    const i = (RESOURCE_CATEGORIES as readonly string[]).indexOf(n);
    return i === -1 ? RESOURCE_CATEGORIES.length : i;
  };
  return [...new Set(names)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
