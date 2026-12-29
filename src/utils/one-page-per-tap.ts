import { router } from 'expo-router';

const SAME_TAP_MS = 700;

/**
 * A slow phone shows nothing for a moment after a tap, so people tap again, and the same page opened twice:
 * Back then seemed not to work. Done here, on the one router every screen uses, so no screen has to think of it.
 * Only for opening on top: replacing a page with itself does no harm, and screens that only pass through need it.
 */
export function onePagePerTap() {
  const push = router.push;
  let last = '';
  let at = 0;
  router.push = (href, options) => {
    const page = JSON.stringify(href);
    if (page === last && Date.now() - at < SAME_TAP_MS) return;
    last = page;
    at = Date.now();
    push(href, options);
  };
}
