import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCurrency, Product } from '../types/commerce';

export function downloadInventoryPdf(
  products: Product[],
  scopeLabel = 'Complete Store Catalog'
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const printedAt = now.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const totalUnits = products.reduce((sum, p) => sum + Number(p.stock || 0), 0);
  const totalValue = products.reduce(
    (sum, p) => sum + Number(p.price || 0) * Number(p.stock || 0),
    0
  );

  // Header block
  doc.setFillColor(20, 20, 19);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 72, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('COMFORT EMPIRE', 40, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(214, 199, 178);
  doc.text(`Inventory & Products Ledger  ·  ${scopeLabel}`, 40, 52);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.text(`Exported: ${printedAt}`, doc.internal.pageSize.getWidth() - 40, 34, {
    align: 'right',
  });
  doc.text(
    `SKUs: ${products.length}  |  Total Units: ${totalUnits}  |  Stock Value: ${formatCurrency(totalValue)}`,
    doc.internal.pageSize.getWidth() - 40,
    52,
    { align: 'right' }
  );

  const rows = products.map((p) => [
    p.sku,
    p.name,
    p.categoryName,
    p.brand,
    formatCurrency(p.price),
    String(p.stock),
    formatCurrency(p.price * p.stock),
    p.status.toUpperCase(),
  ]);

  autoTable(doc, {
    startY: 92,
    head: [['SKU', 'Product Name', 'Category', 'Brand', 'Unit Price', 'Stock', 'Stock Value', 'Status']],
    body: rows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 7,
      textColor: [20, 20, 19],
      lineColor: [229, 226, 220],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [243, 239, 232],
      textColor: [20, 20, 19],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 74, font: 'courier' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { cellWidth: 64 },
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(120, 113, 108);
      doc.text(
        `COMFORT EMPIRE Confidential Inventory Report — Page ${data.pageNumber} of ${pageCount}`,
        40,
        doc.internal.pageSize.getHeight() - 22
      );
    },
  });

  doc.save(`COMFORT_EMPIRE_Inventory_${dateStr}.pdf`);
}
