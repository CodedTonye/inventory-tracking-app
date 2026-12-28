import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MovementResponse, ProductResponse, SaleResponse, SettingsResponse } from '../types/api';
import { formatDate, formatDateTime } from './format';

/** Formats currency as ASCII-safe "NGN 1,250.00" so built-in PDF Helvetica renders cleanly. */
function pdfMoney(amount: number | null | undefined): string {
  const val = Number(amount ?? 0);
  return `NGN ${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const FOREST: [number, number, number] = [11, 79, 58];
const FOREST_DARK: [number, number, number] = [7, 55, 40];
const GOLD: [number, number, number] = [200, 138, 34];
const SAGE: [number, number, number] = [241, 247, 244];

function drawBanner(doc: jsPDF, businessName: string, subtitle: string, meta: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...FOREST);
  doc.rect(14, 12, pageWidth - 28, 28, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(14, 40, pageWidth - 28, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(businessName, 20, 23);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(213, 238, 227);
  doc.text(subtitle, 20, 30);
  doc.setFontSize(8.5);
  doc.text(meta, 20, 36);
}

export function generateDemoInventoryPdf(settings: SettingsResponse, products: ProductResponse[]) {
  const doc = new jsPDF({ orientation: 'landscape' });
  const cur = 'NGN';
  drawBanner(
    doc,
    settings.name,
    'Inventory Valuation & Stock Report',
    `Generated ${new Date().toLocaleString()} • Currency: ${cur} • Active Products: ${products.length}`
  );

  autoTable(doc, {
    startY: 48,
    head: [['SKU', 'Product', 'Category', 'Unit', 'Cost', 'Selling', 'Qty', 'Stock Value', 'Expiry', 'Status']],
    body: products.map((p) => [
      p.sku,
      p.name,
      p.category || '—',
      p.unit,
      pdfMoney(p.costPrice),
      pdfMoney(p.sellingPrice),
      String(p.quantityOnHand),
      pdfMoney(p.costPrice * p.quantityOnHand),
      p.expiryDate ? formatDate(p.expiryDate) : '—',
      p.expired ? 'EXPIRED' : p.quantityOnHand === 0 ? 'OUT OF STOCK' : p.expiringSoon ? 'EXPIRING SOON' : p.lowStock ? 'LOW STOCK' : 'HEALTHY',
    ]),
    headStyles: { fillColor: FOREST_DARK, textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [16, 32, 25] },
    alternateRowStyles: { fillColor: SAGE },
  });

  doc.save('inventory-report.pdf');
}

export function generateDemoMovementsPdf(
  settings: SettingsResponse,
  movements: MovementResponse[],
  products: ProductResponse[]
) {
  const doc = new jsPDF({ orientation: 'landscape' });
  const prodName = (id: number) => {
    const p = products.find((x) => x.id === id);
    return p ? `${p.name} (${p.sku})` : `Product #${id}`;
  };

  drawBanner(
    doc,
    settings.name,
    'Auditable Stock Movement Ledger',
    `Generated ${new Date().toLocaleString()} • ${movements.length} movement(s)`
  );

  autoTable(doc, {
    startY: 48,
    head: [['Date / Time', 'Product', 'Type', 'Change', 'Balance', 'Reference', 'Reason']],
    body: movements.map((m) => [
      formatDateTime(m.createdAt),
      prodName(m.productId),
      m.type,
      m.quantityChange > 0 ? `+${m.quantityChange}` : String(m.quantityChange),
      String(m.quantityAfter),
      m.referenceType ? `${m.referenceType}${m.referenceId ? ` #${m.referenceId}` : ''}` : '—',
      m.reason || '—',
    ]),
    headStyles: { fillColor: FOREST_DARK, textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [16, 32, 25] },
    alternateRowStyles: { fillColor: SAGE },
  });

  doc.save('stock-ledger.pdf');
}

export function generateDemoReceiptPdf(
  settings: SettingsResponse,
  sale: SaleResponse,
  products: ProductResponse[]
) {
  const doc = new jsPDF({ orientation: 'portrait' });
  const cur = 'NGN';
  const subtotal = sale.items.reduce((acc, i) => acc + i.lineTotal, 0);
  const unitOf = (pid: number) => products.find((p) => p.id === pid)?.unit ?? 'unit';

  drawBanner(
    doc,
    settings.name,
    'Official Sales Receipt',
    `Receipt ${sale.receiptNo} • ${formatDateTime(sale.soldAt)} • Status: ${sale.status}`
  );

  doc.setTextColor(16, 32, 25);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(`Buyer / Customer: ${sale.customerName || 'Walk-in Customer'}`, 14, 51);
  doc.setFont('helvetica', 'normal');
  doc.text(`Currency: ${cur}`, 150, 51);

  autoTable(doc, {
    startY: 57,
    head: [['Product', 'Qty & Unit', 'Unit Price', 'Line Total']],
    body: sale.items.map((item) => [
      item.productName,
      `${item.quantity} ${unitOf(item.productId)}${item.qtyReturned > 0 ? ` (${item.qtyReturned} ret.)` : ''}`,
      pdfMoney(item.unitPrice),
      pdfMoney(item.lineTotal),
    ]),
    headStyles: { fillColor: FOREST_DARK, textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: [16, 32, 25] },
    alternateRowStyles: { fillColor: SAGE },
  });

  const afterItemsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;
  const summaryRows: string[][] = [['Subtotal', pdfMoney(subtotal)]];
  if (sale.discount > 0) summaryRows.push(['Discount', `-${pdfMoney(sale.discount)}`]);
  summaryRows.push(['Net Total', pdfMoney(sale.total)]);
  summaryRows.push(['Amount Paid', pdfMoney(sale.amountPaid)]);
  if (sale.refundedAmount > 0) summaryRows.push(['Refunded', pdfMoney(sale.refundedAmount)]);
  if (sale.balance > 0 && sale.status === 'COMPLETED') summaryRows.push(['Balance Due', pdfMoney(sale.balance)]);

  autoTable(doc, {
    startY: afterItemsY + 6,
    margin: { left: 110 },
    body: summaryRows,
    theme: 'grid',
    styles: { fontSize: 9 },
    columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right' } },
  });

  const afterTotalsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? afterItemsY + 42;
  if (sale.payments.length > 0) {
    autoTable(doc, {
      startY: afterTotalsY + 8,
      head: [['Payment Date', 'Method', 'Amount']],
      body: sale.payments.map((p) => [formatDateTime(p.paidAt), p.method, pdfMoney(p.amount)]),
      headStyles: { fillColor: FOREST, textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
    });
  }

  doc.save(`receipt-${sale.receiptNo}.pdf`);
}
