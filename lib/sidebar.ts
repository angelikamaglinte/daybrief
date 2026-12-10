export type SidebarMode = "expanded" | "collapsed" | "hover";
export const SIDEBAR_COOKIE = "db_sidebar";

/** The sidebar mode saved in the cookie, or null when the person hasn't picked one. */
export function parseSidebarMode(v: string | undefined): SidebarMode | null {
  return v === "expanded" || v === "collapsed" || v === "hover" ? v : null;
}
