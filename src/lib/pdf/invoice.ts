import PDFDocument from "pdfkit";
import { formatMoney } from "@/lib/money";

export interface InvoicePdfItem {
  description: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
}

export interface InvoicePdfData {
  invoiceNumber: string;
  status: string;
  currency: string;
  issueDate: Date;
  dueDate: Date;
  organizationName: string;
  organizationAddress?: string | null;
  clientName: string;
  clientCompany?: string | null;
  clientAddress?: string | null;
  items: InvoicePdfItem[];
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  amountPaid: string;
  balanceDue: string;
  notes?: string | null;
  terms?: string | null;
}

const formatDate = (date: Date) => date.toISOString().slice(0, 10);

/** Renders an invoice to a PDF buffer. Runs on the server only. */
export function renderInvoicePdf(data: InvoicePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const money = (value: string) => formatMoney(value, data.currency);

    doc.fontSize(20).text(data.organizationName);
    if (data.organizationAddress) {
      doc.fontSize(9).fillColor("#555555").text(data.organizationAddress);
    }

    doc.moveDown();
    doc.fillColor("#000000").fontSize(16).text(`Invoice ${data.invoiceNumber}`);
    doc.fontSize(10).fillColor("#555555").text(`Status: ${data.status}`);
    doc.text(`Issued: ${formatDate(data.issueDate)}`);
    doc.text(`Due: ${formatDate(data.dueDate)}`);

    doc.moveDown();
    doc.fillColor("#000000").fontSize(11).text("Bill to");
    doc.fontSize(10).fillColor("#333333").text(data.clientCompany ?? data.clientName);
    if (data.clientCompany) doc.text(data.clientName);
    if (data.clientAddress) doc.text(data.clientAddress);

    doc.moveDown();
    doc.fillColor("#000000").fontSize(11).text("Items");
    doc.moveDown(0.4);

    doc.fontSize(9).fillColor("#555555");
    doc.text("Description", 50, doc.y, { continued: true, width: 250 });
    doc.text("Qty", 300, doc.y, { continued: true, width: 60, align: "right" });
    doc.text("Unit", 360, doc.y, { continued: true, width: 90, align: "right" });
    doc.text("Total", 450, doc.y, { width: 95, align: "right" });
    doc.moveDown(0.3);

    doc.fillColor("#000000").fontSize(10);
    for (const item of data.items) {
      const y = doc.y;
      doc.text(item.description, 50, y, { width: 245 });
      doc.text(item.quantity, 300, y, { width: 55, align: "right" });
      doc.text(money(item.unitPrice), 360, y, { width: 85, align: "right" });
      doc.text(money(item.lineTotal), 450, y, { width: 95, align: "right" });
      doc.moveDown(0.3);
    }

    doc.moveDown();
    const totals: [string, string][] = [
      ["Subtotal", money(data.subtotal)],
      ["Discount", `-${money(data.discountAmount)}`],
      ["Tax", money(data.taxAmount)],
      ["Total", money(data.totalAmount)],
      ["Paid", money(data.amountPaid)],
      ["Balance due", money(data.balanceDue)],
    ];

    for (const [label, value] of totals) {
      const y = doc.y;
      doc.fontSize(10).text(label, 360, y, { width: 85, align: "right" });
      doc.text(value, 450, y, { width: 95, align: "right" });
      doc.moveDown(0.2);
    }

    if (data.notes) {
      doc.moveDown().fontSize(9).fillColor("#555555").text(`Notes: ${data.notes}`, 50, doc.y, { width: 495 });
    }
    if (data.terms) {
      doc.moveDown(0.3).fontSize(9).fillColor("#555555").text(`Terms: ${data.terms}`, 50, doc.y, { width: 495 });
    }

    doc.end();
  });
}
