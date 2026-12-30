/** Notices when a page left open is older than what the server now offers. */
const RELOADED_FOR = 'codemixer.reloadedFor';

const versionIn = (html: string) => /<meta name="version" content="(\w+)"/.exec(html)?.[1];

/** True if reloading would bring a newer page. Never true twice for the same one. */
export async function isOutdated(): Promise<boolean> {
  // Absent in development, where Vite does its own reloading.
  const mine = document.querySelector<HTMLMetaElement>('meta[name=version]')?.content;
  if (!mine) return false;
  try {
    const latest = versionIn(await (await fetch(location.pathname, { cache: 'no-store' })).text());
    if (!latest || latest === mine || sessionStorage.getItem(RELOADED_FOR) === latest) return false;
    sessionStorage.setItem(RELOADED_FOR, latest);
    return true;
  } catch {
    return false;
  }
}
