import type { Frame, Page } from 'playwright';

/** Static `display:none` rules for well-known third-party floating widgets (chat,
 * feedback tabs) and leftover consent SDKs. Injected as a <style> so it survives SPA
 * re-renders that would re-add a widget after a one-time JS pass. */
const OVERLAY_HIDE_CSS = `
  #intercom-container, .intercom-lightweight-app, .intercom-launcher,
  #drift-frame-controller, #drift-frame-chat, .drift-frame-controller,
  #hubspot-messages-iframe-container,
  #launcher, #webWidget, iframe#launcher,
  #zsiq_float, .zsiq_floatmain, .zsiq_theme1,
  #tawkchat-container, .tawk-min-container, iframe[title*="chat" i],
  .crisp-client, #crisp-chatbox,
  .fb_dialog, .fb-customerchat,
  #onetrust-consent-sdk, #usercentrics-root, #CybotCookiebotDialog,
  [class*="cookie" i][class*="banner" i], [id*="cookie" i][id*="banner" i],
  [class*="livechat" i], [id*="livechat" i], [class*="chat-widget" i], [id*="chat-widget" i] {
    display: none !important;
  }
`;

/** Known accept buttons across common consent-management platforms. */
const CONSENT_SELECTORS = [
  '#onetrust-accept-btn-handler',
  '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
  '#CybotCookiebotDialogBodyButtonAccept',
  '.cmpboxbtnyes',
  'button[aria-label*="accept" i]',
  '.cookie-accept', '.accept-cookies', '.js-accept-cookies',
  '[data-testid*="accept" i]', '[data-cookiebanner="accept_button"]',
];

/** Visible text (TR + EN) of an "accept (all)" consent button. Anchored so we don't
 * match an "Accept" buried in a paragraph. Playwright `getByText` pierces open shadow
 * DOM (akbank's banner is a shadow-DOM web component) and we also scan child frames. */
const CONSENT_PHRASES: RegExp[] = [
  /^t[üu]m[üu]n[üu] kabul et$/i, /^t[üu]m[üu]n[üu] kabul$/i, /^hepsini kabul$/i,
  /^kabul et$/i, /^kabul ediyorum$/i, /^onayla$/i, /^anladım$/i,
  /^accept all cookies$/i, /^accept all$/i, /^accept cookies$/i, /^accept$/i,
  /^allow all$/i, /^allow$/i, /^got it$/i, /^i agree$/i, /^agree$/i,
];

const CLOSE_PHRASES: RegExp[] = [/^close$/i, /^kapat$/i, /^×$/, /^✕$/, /^✖$/];

async function clickFirst(loc: ReturnType<Frame['getByText']>): Promise<boolean> {
  try {
    if ((await loc.count()) === 0) return false;
    await loc.first().click({ timeout: 1500 });
    return true;
  } catch {
    return false;
  }
}

/** Click an accept button for a cookie/consent banner (shadow DOM + child frames). */
async function clickConsent(page: Page): Promise<boolean> {
  for (const frame of page.frames()) {
    for (const phrase of CONSENT_PHRASES) {
      if (await clickFirst(frame.getByText(phrase))) return true;
    }
  }
  for (const sel of CONSENT_SELECTORS) {
    if (await clickFirst(page.locator(sel))) return true;
  }
  return false;
}

/** Dismiss a delayed pop-up / modal: Escape, then an explicit close control. */
async function dismissModal(page: Page): Promise<void> {
  await page.keyboard.press('Escape').catch(() => {});
  for (const frame of page.frames()) {
    for (const phrase of CLOSE_PHRASES) {
      if (await clickFirst(frame.getByRole('button', { name: phrase }))) return;
    }
  }
  for (const sel of ['[aria-label*="close" i]', '[aria-label*="kapat" i]', '.modal-close', '.popup-close', '[data-dismiss="modal"]']) {
    if (await clickFirst(page.locator(sel))) return;
  }
}

/** Hide leftover consent banners and corner-anchored floating widgets (chat bubbles,
 * edge promo tabs) that clicking didn't remove — they otherwise repeat in every tile.
 * Re-runnable: some SPAs re-inject these on scroll, so call it again before each tile. */
export async function hideFloatingWidgets(page: Page): Promise<void> {
  await page.evaluate(() => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const consentRe = /çerez|cookie|consent|kvkk|gizlilik politikas|kabul et/i;

    // The visible bit (a chat bubble, an edge tab's label) is often a normal-flow
    // child of a `position:fixed` wrapper; climb to that wrapper so we hide the whole
    // widget, not just its text.
    const fixedAncestor = (start: HTMLElement): HTMLElement | null => {
      let n: HTMLElement | null = start;
      while (n && n !== document.body) {
        const p = getComputedStyle(n).position;
        if (p === 'fixed' || p === 'sticky') return n;
        n = n.parentElement;
      }
      return null;
    };

    document.querySelectorAll('body *').forEach((node) => {
      const el = node as HTMLElement;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;

      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const small = r.width < vw * 0.5 && r.height < vh * 0.85;
      const sideBand = cx > vw * 0.72 || cx < vw * 0.28;
      const edgeGlued = r.right > vw - 6 || r.left < 6;
      // Bottom-corner bubble, or a narrow vertical tab glued to a side edge.
      const corner = small && ((cy > vh * 0.55 && sideBand) || (sideBand && edgeGlued && r.height < vh * 0.7));
      const consentBanner = consentRe.test(el.textContent || '') && r.width > vw * 0.3 && r.height < vh * 0.6;
      if (!corner && !consentBanner) return;

      const anc = fixedAncestor(el);
      if (!anc) return;
      const ar = anc.getBoundingClientRect();
      // Keep the main top header/nav; only hide widget-sized (not full-width) wrappers.
      if (ar.top < vh * 0.2 && ar.width > vw * 0.7) return;
      if (ar.width > vw * 0.6) return;
      anc.style.setProperty('display', 'none', 'important');
    });
  }).catch(() => {});
}

/**
 * Best-effort: dismiss cookie/consent banners (click accept), close delayed
 * pop-ups/modals (Escape + close button), and hide persistent floating widgets
 * (chat bubbles, edge tabs) so they don't follow the page through every tile and
 * muddy the design analysis. Never throws — overlays are nice-to-remove, not critical.
 */
export async function dismissOverlays(page: Page): Promise<void> {
  await page.addStyleTag({ content: OVERLAY_HIDE_CSS }).catch(() => {});
  await clickConsent(page);
  await dismissModal(page);
  await hideFloatingWidgets(page);
}
