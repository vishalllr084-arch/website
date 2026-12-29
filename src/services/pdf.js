import { downloadBlob } from '../utils/files';
import { pdfText, safeFileName } from './importExport';

export const INK = [22, 29, 46];
export const MUTED = [90, 100, 120];
export const LEFT = 14;
export const WIDTH = 182; // A4 portrait without the margins

/** A PDF report that is written from top to bottom. y is where the next line goes. */
export async function startPdf(title, subtitle) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF();
  const bottom = doc.internal.pageSize.getHeight() - 16;
  const pdf = {
    doc,
    y: 18,
    text(value, size, { color = INK, bold = false, x = LEFT } = {}) { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color); doc.text(value, x, pdf.y); },
    /** Starts a new page when less than this is left. */
    room(height) { if (pdf.y + height > bottom) { doc.addPage(); pdf.y = 18; } },
    /** Four headline values next to each other. items: [[value, label]] */
    figures(items) {
      pdf.y += 13;
      items.forEach(([value, label], i) => {
        const x = LEFT + i * (WIDTH / items.length);
        pdf.text(pdfText(value), 13, { bold: true, x });
        pdf.y += 5; pdf.text(label, 8, { color: MUTED, x }); pdf.y -= 5;
      });
      pdf.y += 11;
    },
    /** columns: [{ key, label, width? }] */
    table(heading, columns, rows, empty) {
      pdf.room(24);
      pdf.text(heading, 12, { bold: true });
      pdf.y += 3;
      if (!rows.length) { pdf.y += 3; pdf.text(empty, 9, { color: MUTED }); pdf.y += 11; return; }
      autoTable(doc, {
        startY: pdf.y, margin: { left: LEFT, right: LEFT, bottom: 16 }, head: [columns.map((c) => c.label)], body: rows.map((r) => columns.map((c) => pdfText(r[c.key]))),
        styles: { fontSize: 8, textColor: INK, overflow: 'linebreak' }, headStyles: { fillColor: [47, 86, 217], textColor: 255 }, rowPageBreak: 'avoid',
        columnStyles: Object.fromEntries(columns.map((c, i) => [i, { cellWidth: c.width || 'auto' }])),
      });
      pdf.y = doc.lastAutoTable.finalY + 11;
    },
    /** Numbers the pages and downloads the file. */
    finish(filename) {
      const pages = doc.getNumberOfPages();
      for (let p = 1; p <= pages; p += 1) { doc.setPage(p); pdf.y = bottom + 8; pdf.text(`Page ${p} of ${pages}`, 8, { color: MUTED }); }
      downloadBlob(doc.output('blob'), `${safeFileName(filename)}.pdf`);
    },
  };
  doc.setFontSize(17);
  doc.setFont('helvetica', 'bold');
  const lines = doc.splitTextToSize(pdfText(title), WIDTH);
  pdf.text(lines, 17, { bold: true });
  pdf.y += lines.length * 7;
  pdf.text(pdfText(subtitle), 9, { color: MUTED });
  return pdf;
}
