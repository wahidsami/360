import { describe, expect, it } from 'vitest';
import { discoverSemanticItems } from './semanticDiscovery';

describe('discoverSemanticItems', () => {
  it('discovers headings, named regions, cards, table columns and content, actions, and dialogs', () => {
    const root = document.createElement('main');
    root.setAttribute('aria-label', 'Report workspace');
    root.innerHTML = `
      <h1>Project report</h1>
      <section aria-label="Audit findings">
        <h2>Critical findings</h2>
        <button>Review findings</button>
        <a href="/app/findings">Open findings</a>
      </section>
      <div data-semantic="card"><h3>Completion</h3><p>82 percent</p></div>
      <table aria-label="Recent projects">
        <thead><tr><th scope="col">Project</th><th scope="col">Status</th></tr></thead>
        <tbody><tr><td>North Star</td><td>Active</td></tr></tbody>
      </table>
      <div role="dialog" aria-label="Edit report"><h2>Report details</h2><button>Save report</button></div>
    `;
    const externalDialog = document.createElement('div');
    externalDialog.setAttribute('role', 'dialog');
    externalDialog.setAttribute('aria-label', 'Notification details');
    externalDialog.innerHTML = '<p>Notification content</p><button>Open notification</button>';
    document.body.append(externalDialog);

    const items = discoverSemanticItems(root);
    const descriptions = items.map((item) => `${item.kind}: ${item.label}`);

    expect(descriptions).toContain('landmark: Report workspace');
    expect(descriptions).toContain('heading: Project report');
    expect(descriptions).toContain('section: Audit findings');
    expect(descriptions).toContain('card: Completion');
    expect(descriptions).toContain('table: Recent projects');
    expect(descriptions).toContain('column: Project');
    expect(descriptions).toContain('row: North Star Active');
    expect(descriptions).toContain('dialog: Edit report');
    expect(descriptions).toContain('dialog: Notification details');
    expect(descriptions).toContain('button: Review findings');
    expect(descriptions).toContain('link: Open findings');
    expect(items.find((item) => item.kind === 'table')?.details).toMatchObject({ columns: ['Project', 'Status'], rows: 1 });
    expect(items.find((item) => item.kind === 'table')?.details).toMatchObject({ examples: ['North Star, Active'] });
    expect(items.find((item) => item.label === 'Completion')?.details).toMatchObject({ type: 'text', text: expect.stringContaining('82 percent') });
    externalDialog.remove();
  });

  it('refreshes from the live DOM and scopes discovery to an entered section', () => {
    const root = document.createElement('main');
    root.innerHTML = '<section aria-label="Client profile"><h2>Profile</h2><button>Edit profile</button></section>';
    const section = root.querySelector<HTMLElement>('section')!;

    const insideSection = discoverSemanticItems(section, false);
    expect(insideSection.map((item) => item.label)).toEqual(['Profile', 'Edit profile']);

    const dynamicLink = document.createElement('a');
    dynamicLink.href = '/app/clients/42';
    dynamicLink.textContent = 'Open client record';
    section.append(dynamicLink);

    expect(discoverSemanticItems(section, false).map((item) => item.label)).toContain('Open client record');
  });

  it('uses Arabic visible names and retains native link and button kinds', () => {
    const root = document.createElement('main');
    root.dir = 'rtl';
    root.innerHTML = '<h2>ملخص العميل</h2><a href="/app/clients">العملاء</a><button>عرض المشاريع</button>';

    const items = discoverSemanticItems(root);

    expect(items.find((item) => item.kind === 'heading')?.label).toBe('ملخص العميل');
    expect(items.find((item) => item.kind === 'link')?.label).toBe('العملاء');
    expect(items.find((item) => item.kind === 'button')?.label).toBe('عرض المشاريع');
  });

  it('omits hidden, inert, and disabled targets', () => {
    const root = document.createElement('main');
    root.innerHTML = `
      <section hidden><h2>Hidden section</h2><button>Hidden action</button></section>
      <div aria-hidden="true"><a href="/secret">Hidden link</a></div>
      <button disabled>Disabled action</button>
    `;

    const labels = discoverSemanticItems(root).map((item) => item.label);
    expect(labels).not.toContain('Hidden section');
    expect(labels).not.toContain('Hidden action');
    expect(labels).not.toContain('Hidden link');
    expect(labels).not.toContain('Disabled action');
  });
});
