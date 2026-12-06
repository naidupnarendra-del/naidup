import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Business, BusinessSettings, Sale } from '@/src/types/database';

/**
 * Format currency in Indian Rupee (₹) with Indian numbering system (lakhs/crores).
 */
export function formatINR(value: number | string | null | undefined, showDecimals = true): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(num);
}

/**
 * Format numbers using Indian numbering system (e.g., 1,25,000).
 */
export function formatIndianNumber(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '0';
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 3,
  }).format(num);
}

/**
 * Format ISO date string into DD/MM/YYYY as specified.
 */
export function formatDateDDMMYYYY(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '—';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return String(dateInput);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function todayISODate(): string {
  return new Date().toISOString().split('T')[0];
}

export function exportRowsToCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTableToPDF(
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  filename: string
): void {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(16);
  doc.setTextColor(20, 33, 61);
  doc.text('STOCKIFY — ' + title, 14, 18);
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, 14, 25);

  autoTable(doc, {
    startY: 32,
    head: [headers],
    body: rows,
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [20, 33, 61], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function downloadSaleInvoicePDF(
  sale: Sale,
  business: Business | null,
  settings: BusinessSettings | null
): void {
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.setTextColor(20, 33, 61);
  doc.text(business?.name ?? 'STOCKIFY STORE', 14, 20);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const bizAddress = [business?.address, business?.city, business?.state, business?.postal_code]
    .filter(Boolean)
    .join(', ');
  if (bizAddress) doc.text(bizAddress, 14, 26);
  if (business?.phone || business?.email) {
    doc.text(`Phone: ${business?.phone ?? '—'}  |  Email: ${business?.email ?? '—'}`, 14, 31);
  }
  if (business?.gstin) {
    doc.text(`GSTIN: ${business.gstin}`, 14, 36);
  }

  doc.setFontSize(14);
  doc.setTextColor(37, 99, 235);
  doc.text('TAX INVOICE', 196, 20, { align: 'right' });

  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Invoice #: ${sale.invoice_number}`, 196, 27, { align: 'right' });
  doc.text(`Date: ${formatDateDDMMYYYY(sale.sale_date)}`, 196, 32, { align: 'right' });
  doc.text(`Status: ${sale.status.toUpperCase()}`, 196, 37, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 43, 196, 43);

  doc.setFontSize(10);
  doc.setTextColor(20, 33, 61);
  doc.text('Bill To:', 14, 51);
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(sale.customer?.full_name ?? 'Walk-in Customer', 14, 57);
  if (sale.customer?.phone) doc.text(`Phone: ${sale.customer.phone}`, 14, 62);
  if (sale.customer?.address) {
    doc.text(
      [sale.customer.address, sale.customer.city, sale.customer.state].filter(Boolean).join(', '),
      14,
      67
    );
  }

  const items = sale.sale_items ?? [];
  autoTable(doc, {
    startY: 75,
    head: [['#', 'Product', 'SKU', 'Qty', 'Unit Price (₹)', 'Total (₹)']],
    body: items.map((item, idx) => [
      idx + 1,
      item.product_name,
      item.sku,
      Number(item.quantity).toString(),
      Number(item.unit_price).toFixed(2),
      Number(item.line_total).toFixed(2),
    ]),
    headStyles: { fillColor: [20, 33, 61], textColor: [255, 255, 255] },
    styles: { fontSize: 9 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 130;
  const rightX = 196;
  doc.setFontSize(9.5);
  doc.text(`Subtotal: Rs. ${Number(sale.subtotal).toFixed(2)}`, rightX, finalY + 10, { align: 'right' });
  doc.text(`Discount: Rs. ${Number(sale.discount).toFixed(2)}`, rightX, finalY + 16, { align: 'right' });
  doc.text(`Tax: Rs. ${Number(sale.tax).toFixed(2)}`, rightX, finalY + 22, { align: 'right' });
  doc.setFontSize(11);
  doc.setTextColor(20, 33, 61);
  doc.text(`Grand Total: Rs. ${Number(sale.grand_total).toFixed(2)}`, rightX, finalY + 30, { align: 'right' });
  doc.setFontSize(9.5);
  doc.setTextColor(22, 163, 74);
  doc.text(`Amount Paid: Rs. ${Number(sale.amount_paid).toFixed(2)}`, rightX, finalY + 36, { align: 'right' });
  doc.setTextColor(sale.due_amount > 0 ? 220 : 100, sale.due_amount > 0 ? 38 : 116, sale.due_amount > 0 ? 38 : 139);
  doc.text(`Balance Due: Rs. ${Number(sale.due_amount).toFixed(2)}`, rightX, finalY + 42, { align: 'right' });

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    settings?.invoice_footer ?? 'Thank you for your business. Powered by STOCKIFY.',
    14,
    280
  );

  doc.save(`${sale.invoice_number}.pdf`);
}
