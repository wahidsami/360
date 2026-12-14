import { describe, expect, it } from 'vitest';
import { buildClientsPdfHtml, buildClientsXlsx, filterClientDataset, summarizeClientDataset } from './clientExports';

describe('client KPI and export helpers', () => {
  it('applies the active search, status and industry filters and keeps the list default that excludes archived clients', () => {
    const clients = [
      { id: '1', name: 'North', contactPerson: 'Nora', status: 'active', industry: 'Public' },
      { id: '2', name: 'South', contactPerson: 'Sam', status: 'inactive', industry: 'Public' },
      { id: '3', name: 'North Archived', contactPerson: null, status: 'archived', industry: 'Public' },
      { id: '4', name: 'North Private', contactPerson: 'Nina', status: 'active', industry: 'Private' },
    ];
    expect(filterClientDataset(clients, { search: 'north', status: 'active', industry: 'Public' }).map((client) => client.id)).toEqual(['1']);
    expect(filterClientDataset(clients, {}).map((client) => client.id)).toEqual(['1', '2', '4']);
  });

  it('counts only the authorized client dataset and unique associated projects, including archived clients in total', () => {
    const summary = summarizeClientDataset(
      [{ id: 'a', status: 'active' }, { id: 'i', status: 'inactive' }, { id: 'z', status: 'archived' }],
      [{ id: 'p1', clientId: 'a' }, { id: 'p1', clientId: 'a' }, { id: 'p2', clientId: 'i' }, { id: 'orphan', clientId: 'outside-scope' }],
    );
    expect(summary.total).toBe(3);
    expect(summary.active).toBe(1);
    expect(summary.inactive).toBe(1);
    expect(summary.projects).toBe(2);
    expect(summary.projectCounts.get('a')).toBe(1);
  });

  it('produces an OpenXML Excel workbook with RTL sheet order when requested', async () => {
    const workbook = buildClientsXlsx([{ name: 'عميل', status: 'نشط', industry: 'خدمات', contactPerson: 'مسؤول', email: 'contact@example.test', phone: '+966555555', website: 'https://example.test', address: 'الرياض', projectCount: 2 }], ['العميل', 'الحالة'], true, 'العملاء');
    expect(workbook.type).toContain('spreadsheetml.sheet');
    const bytes = new Uint8Array(await workbook.arrayBuffer());
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const archiveText = new TextDecoder().decode(bytes);
    expect(archiveText).toContain('rightToLeft="1"');
    expect(archiveText).toContain('name="العملاء"');
    expect(archiveText).toContain('عميل');
    expect(archiveText).toContain('contact@example.test');
    expect(archiveText).toContain('https://example.test');
    expect(archiveText).toContain('<v>2</v>');
  });

  it('escapes report data and sets Arabic direction for printable PDF output', () => {
    const html = buildClientsPdfHtml([{ name: '<img src=x>', status: 'نشط', industry: 'خدمات', contactPerson: 'مسؤول', email: 'contact@example.test', phone: '+966555555', website: 'https://example.test', address: 'الرياض', projectCount: 3 }], ['العميل'], 'تقرير العملاء', 'ar');
    expect(html).toContain('<html lang="ar" dir="rtl">');
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html).toContain('contact@example.test');
    expect(html).toContain('3</td>');
    expect(html).not.toContain('<td><img src=x></td>');
  });
});
