/**
 * Whether a nav link is the current location (path-only; ignores query on pathname).
 */
export function isProductNavActive(pathname: string, href: string): boolean {
  const [path] = href.split("?");
  if (path === "/hq") {
    return pathname === "/hq";
  }
  if (path === "/chapter") {
    return pathname === "/chapter";
  }
  if (path === "/chapter/dj/announcements") {
    return pathname === "/chapter/dj/announcements";
  }
  if (path === "/chapter/dj/profile") {
    return pathname === "/chapter/dj/profile";
  }
  if (path === "/chapter/dj/activity") {
    return pathname === "/chapter/dj/activity";
  }
  if (path === "/chapter/bar") {
    if (pathname === "/chapter/bar") return true;
    if (pathname.startsWith("/chapter/bar/")) return true;
    return false;
  }
  if (path === "/hq/bar") {
    return pathname === "/hq/bar" || pathname.startsWith("/hq/bar/");
  }
  if (path === "/hq/bitb") {
    return pathname === "/hq/bitb" || pathname.startsWith("/hq/bitb/");
  }
  if (path === "/chapter/bitb") {
    if (pathname === "/chapter/bitb") return true;
    if (pathname.startsWith("/chapter/bitb/")) return true;
    return false;
  }
  if (path.startsWith("/chapter/dj/bitb-payout")) {
    return pathname.startsWith("/chapter/dj/bitb-payout");
  }
  if (path.startsWith("/services/bitb")) {
    return pathname.startsWith("/services/bitb");
  }
  if (path === "/chapter/dj") {
    if (pathname === "/chapter/dj") return true;
    if (pathname.startsWith("/chapter/dj/bookings")) return true;
    return false;
  }
  return pathname === path || pathname.startsWith(`${path}/`);
}
