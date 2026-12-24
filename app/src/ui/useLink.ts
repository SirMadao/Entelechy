import { useEffect, useRef } from "react";

/**
 * Follows what comes after "?" in this module's address, when it opens and
 * each time a link to it is followed while it is already open. The query is
 * then dropped, so a reload doesn't do it again.
 */
export function useLink(route: string, follow: (q: URLSearchParams) => void, ready = true) {
  const latest = useRef(follow);
  latest.current = follow;
  useEffect(() => {
    if (!ready) return;
    const read = () => {
      const [path, query] = location.hash.split("?");
      if (path !== `#/${route}` || !query) return;
      history.replaceState(null, "", path);
      latest.current(new URLSearchParams(query));
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [route, ready]);
}
