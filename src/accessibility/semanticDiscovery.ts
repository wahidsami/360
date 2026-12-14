export type SemanticKind =
  | 'heading'
  | 'landmark'
  | 'section'
  | 'card'
  | 'table'
  | 'column'
  | 'row'
  | 'dialog'
  | 'link'
  | 'button';

export type SemanticDetails =
  | { type: 'text'; text: string }
  | { type: 'headingLevel'; level: number }
  | { type: 'table'; columns: string[]; rows: number; examples: string[] };

export interface SemanticItem {
  key: string;
  kind: SemanticKind;
  label: string;
  details?: SemanticDetails;
  element: HTMLElement;
  canEnter: boolean;
}

const DISCOVERY_SELECTOR = [
  'h1, h2, h3, h4, h5, h6',
  'header, nav, main, aside, footer, [role="region"]',
  'section, article',
  '[data-semantic="card"]',
  'table',
  'thead th[scope="col"], th[scope="col"], tbody tr',
  '[role="dialog"]',
  'a[href]',
  'button:not([disabled])',
].join(',');

function cleanText(value: string | null | undefined) {
  return (value || '').replace(/\s+/g, ' ').trim();
}

function explicitName(element: HTMLElement): string {
  const ariaLabel = cleanText(element.getAttribute('aria-label'));
  if (ariaLabel) return ariaLabel;

  const labelledBy = cleanText(element.getAttribute('aria-labelledby'))
    .split(' ')
    .filter(Boolean)
    .map((id) => cleanText(document.getElementById(id)?.textContent))
    .filter(Boolean)
    .join(' ');
  if (labelledBy) return labelledBy;

  return cleanText(element.getAttribute('title'));
}

function accessibleName(element: HTMLElement): string {
  const explicit = explicitName(element);
  if (explicit) return explicit;

  if (element instanceof HTMLTableRowElement) {
    return Array.from(element.cells).map((cell) => cleanText(cell.textContent)).filter(Boolean).join(' ');
  }

  const text = cleanText(element.innerText || element.textContent);
  if (text) return text;

  if (element instanceof HTMLImageElement) return cleanText(element.alt);
  const imageAlt = Array.from(element.querySelectorAll('img[alt]'))
    .map((image) => cleanText(image.getAttribute('alt')))
    .filter(Boolean)
    .join(' ');
  return imageAlt;
}

function isAvailable(element: HTMLElement) {
  if (element.closest('[hidden], [aria-hidden="true"], [inert], [data-semantic-browser]')) return false;
  if (element.getAttribute('aria-disabled') === 'true') return false;
  if (element instanceof HTMLButtonElement && element.disabled) return false;
  for (let ancestor: HTMLElement | null = element; ancestor; ancestor = ancestor.parentElement) {
    const style = window.getComputedStyle(ancestor);
    if (style.display === 'none' || style.visibility === 'hidden' || style.contentVisibility === 'hidden') return false;
  }
  return true;
}

function tableDetails(table: HTMLTableElement): SemanticDetails {
  const headers = Array.from(table.querySelectorAll<HTMLTableCellElement>('thead th, th[scope="col"]'))
    .map((header) => cleanText(header.textContent))
    .filter(Boolean);
  const rows = Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr'));
  const rowSummary = rows.slice(0, 3).map((row) =>
    Array.from(row.cells).map((cell) => cleanText(cell.textContent)).filter(Boolean).join(', '),
  ).filter(Boolean);
  return { type: 'table', columns: headers, rows: rows.length, examples: rowSummary };
}

function kindFor(element: HTMLElement): SemanticKind | null {
  const tag = element.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return 'heading';
  if (tag === 'th') return 'column';
  if (tag === 'tr') return 'row';
  if (tag === 'table') return 'table';
  if (element.getAttribute('role') === 'dialog') return 'dialog';
  if (element.matches('[data-semantic="card"]')) return 'card';
  if (tag === 'section' || tag === 'article') return 'section';
  if (/^(header|nav|main|aside|footer)$/.test(tag) || element.getAttribute('role') === 'region') return 'landmark';
  if (tag === 'a') return 'link';
  if (tag === 'button') return 'button';
  return null;
}

function defaultLabel(kind: SemanticKind) {
  const labels: Record<SemanticKind, string> = {
    heading: 'Unnamed heading',
    landmark: 'Unnamed region',
    section: 'Unnamed section',
    card: 'Unnamed card',
    table: 'Table',
    column: 'Unnamed column',
    row: 'Unnamed row',
    dialog: 'Unnamed dialog',
    link: 'Unnamed link',
    button: 'Unnamed button',
  };
  return labels[kind];
}

/** Discover live semantic targets from the current DOM; no parallel page model is retained. */
export function discoverSemanticItems(root: HTMLElement, includeRoot = true): SemanticItem[] {
  const elements = Array.from(root.querySelectorAll<HTMLElement>(DISCOVERY_SELECTOR));
  if (includeRoot && root.matches(DISCOVERY_SELECTOR)) elements.unshift(root);
  if (includeRoot) {
    const externalDialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'))
      .filter((dialog) => !root.contains(dialog) && !dialog.querySelector('[data-semantic-browser]'));
    elements.push(...externalDialogs);
  }

  return elements.flatMap((element, index) => {
    if (!isAvailable(element)) return [];
    const kind = kindFor(element);
    if (!kind) return [];
    const heading = element.querySelector<HTMLElement>('h1, h2, h3, h4, h5, h6');
    const label = explicitName(element)
      || ((kind === 'section' || kind === 'card') && heading ? accessibleName(heading) : '')
      || accessibleName(element)
      || defaultLabel(kind);
    const rawDetails = kind === 'table'
      ? tableDetails(element as HTMLTableElement)
      : kind === 'card'
        ? { type: 'text' as const, text: cleanText(element.innerText || element.textContent).slice(0, 400) }
        : kind === 'heading'
          ? { type: 'headingLevel' as const, level: Number(element.tagName.substring(1)) }
          : undefined;
    const canEnter = ['section', 'card', 'landmark', 'table', 'dialog'].includes(kind);
    return [{
      key: `${kind}-${element.id || index}-${label}`,
      kind,
      label,
      details: rawDetails,
      element,
      canEnter,
    }];
  });
}
