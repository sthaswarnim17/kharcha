import { strToU8, zipSync } from 'fflate';

// Builds small .xlsx files for tests, so no real spending data is ever needed in the repo.

export type TestCell =
  | string
  | number
  | null
  | { date: string }
  | { inline: string }
  | { rich: string[] }
  | { error: string }
  | { formula: string; value: number };

export interface TestSheet {
  name: string;
  rows: TestCell[][];
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const column = (i: number) => {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

export function makeXlsx(sheets: TestSheet[], opts: { date1904?: boolean } = {}): Uint8Array {
  const epoch = opts.date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const serial = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return (Date.UTC(y, m - 1, d) - epoch) / 86_400_000;
  };
  const strings: string[] = [];
  const index = new Map<string, number>();
  const shared = (xml: string) => {
    let i = index.get(xml);
    if (i === undefined) {
      i = strings.length;
      strings.push(xml);
      index.set(xml, i);
    }
    return i;
  };

  const files: Record<string, Uint8Array> = {};
  sheets.forEach((sheet, si) => {
    const rows = sheet.rows
      .map((row, ri) => {
        const cells = row
          .map((cell, ci) => {
            const r = `${column(ci)}${ri + 1}`;
            if (cell === null) return '';
            if (typeof cell === 'number') return `<c r="${r}"><v>${cell}</v></c>`;
            if (typeof cell === 'string') return `<c r="${r}" t="s"><v>${shared(`<t xml:space="preserve">${esc(cell)}</t>`)}</v></c>`;
            if ('date' in cell) return `<c r="${r}" s="1"><v>${serial(cell.date)}</v></c>`;
            if ('inline' in cell) return `<c r="${r}" t="inlineStr"><is><t>${esc(cell.inline)}</t></is></c>`;
            if ('rich' in cell) {
              const runs = cell.rich.map((t) => `<r><rPr><b/></rPr><t>${esc(t)}</t></r>`).join('');
              return `<c r="${r}" t="s"><v>${shared(`${runs}<rPh sb="0" eb="1"><t>ignored</t></rPh>`)}</v></c>`;
            }
            if ('error' in cell) return `<c r="${r}" t="e"><v>${esc(cell.error)}</v></c>`;
            return `<c r="${r}"><f>${esc(cell.formula)}</f><v>${cell.value}</v></c>`;
          })
          .join('');
        return `<row r="${ri + 1}">${cells}</row>`;
      })
      .join('');
    files[`xl/worksheets/sheet${si + 1}.xml`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`,
    );
  });

  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const pr = opts.date1904 ? '<workbookPr date1904="1"/>' : '<workbookPr/>';
  const sheetList = sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
  files['xl/workbook.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><workbook ${ns}>${pr}<sheets>${sheetList}</sheets></workbook>`);
  const rels = sheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join('');
  files['xl/_rels/workbook.xml.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`,
  );
  files['xl/sharedStrings.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.map((s) => `<si>${s}</si>`).join('')}</sst>`,
  );
  files['[Content_Types].xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
  );
  return zipSync(files);
}
