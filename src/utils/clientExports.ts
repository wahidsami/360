export interface ClientExportRow {
  name: string;
  status: string;
  industry: string;
  contactPerson: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  projectCount: number;
}

export function summarizeClientDataset(clients: Array<{ id: string; status: string }>, projects: Array<{ id: string; clientId: string }>) {
  const visibleClientIds = new Set(clients.map((client) => client.id));
  const uniqueProjects = new Map(projects.filter((project) => visibleClientIds.has(project.clientId)).map((project) => [project.id, project.clientId]));
  const projectCounts = new Map<string, number>();
  uniqueProjects.forEach((clientId) => projectCounts.set(clientId, (projectCounts.get(clientId) || 0) + 1));
  return {
    total: clients.length,
    active: clients.filter((client) => client.status.toLowerCase() === 'active').length,
    inactive: clients.filter((client) => client.status.toLowerCase() === 'inactive').length,
    projects: uniqueProjects.size,
    projectCounts,
  };
}

export function filterClientDataset<T extends { name: string; contactPerson?: string | null; status: string; industry?: string | null }>(
  clients: T[],
  filters: { search?: string; status?: string; industry?: string },
) {
  const search = (filters.search || '').trim().toLocaleLowerCase();
  return clients.filter((client) => {
    if (search && !`${client.name} ${client.contactPerson || ''}`.toLocaleLowerCase().includes(search)) return false;
    if (filters.status && filters.status !== 'all' && client.status !== filters.status) return false;
    if ((!filters.status || filters.status === 'all') && client.status === 'archived') return false;
    if (filters.industry && filters.industry !== 'all' && client.industry !== filters.industry) return false;
    return true;
  });
}

const escapeXml = (value: unknown) => String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]!);

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStore(files: Array<{ name: string; content: string }>): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  files.forEach(({ name, content }) => {
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(content);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true); localView.setUint16(4, 20, true); localView.setUint16(6, 0x0800, true);
    localView.setUint32(14, crc, true); localView.setUint32(18, data.length, true); localView.setUint32(22, data.length, true);
    localView.setUint16(26, nameBytes.length, true); local.set(nameBytes, 30); local.set(data, 30 + nameBytes.length);
    localParts.push(local);
    const central = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true); centralView.setUint16(4, 20, true); centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true); centralView.setUint32(16, crc, true); centralView.setUint32(20, data.length, true);
    centralView.setUint32(24, data.length, true); centralView.setUint16(28, nameBytes.length, true); centralView.setUint32(42, offset, true);
    central.set(nameBytes, 46); centralParts.push(central); offset += local.length;
  });
  const centralSize = centralParts.reduce((sum, item) => sum + item.length, 0);
  const end = new Uint8Array(22); const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true); view.setUint16(8, files.length, true); view.setUint16(10, files.length, true);
  view.setUint32(12, centralSize, true); view.setUint32(16, offset, true);
  return new Blob([...localParts, ...centralParts, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function buildClientsXlsx(rows: ClientExportRow[], headers: string[], rtl: boolean, sheetName = 'Clients'): Blob {
  const allRows = [headers, ...rows.map((row) => [row.name, row.status, row.industry, row.contactPerson, row.email, row.phone, row.website, row.address, row.projectCount])];
  const sheetRows = allRows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, columnIndex) => {
    const reference = `${String.fromCharCode(65 + columnIndex)}${rowIndex + 1}`;
    return typeof value === 'number'
      ? `<c r="${reference}"><v>${value}</v></c>`
      : `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return zipStore([
    { name: '[Content_Types].xml', content: '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
    { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', content: `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${escapeXml(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', content: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', content: `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}/></sheetViews><sheetData>${sheetRows}</sheetData></worksheet>` },
  ]);
}

export function buildClientsPdfHtml(rows: ClientExportRow[], headers: string[], title: string, locale: 'ar' | 'en'): string {
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const tableRows = rows.map((row) => [row.name, row.status, row.industry, row.contactPerson, row.email, row.phone, row.website, row.address, row.projectCount]
    .map((value) => `<td>${escapeXml(value)}</td>`).join('')).map((cells) => `<tr>${cells}</tr>`).join('');
  return `<!doctype html><html lang="${locale}" dir="${direction}"><head><meta charset="utf-8"><title>${escapeXml(title)}</title><style>body{font-family:Tahoma,Arial,"Noto Naskh Arabic","Noto Sans Arabic",sans-serif;margin:24px;color:#172033}h1{font-size:22px}table{border-collapse:collapse;width:100%;font-size:10px}th,td{border:1px solid #cbd5e1;padding:7px;text-align:start;vertical-align:top;overflow-wrap:anywhere}th{background:#eef2f7} @page{size:A4 landscape;margin:12mm} @media print{body{margin:0}}</style></head><body><h1>${escapeXml(title)}</h1><table><thead><tr>${headers.map((header) => `<th>${escapeXml(header)}</th>`).join('')}</tr></thead><tbody>${tableRows}</tbody></table></body></html>`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
