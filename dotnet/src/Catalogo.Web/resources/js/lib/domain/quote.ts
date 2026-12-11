import type { ResolvedLine } from './cart';
import { STORE, WHATSAPP_NUMBER, formatPrice, unitLabel } from './products';

export function buildWhatsAppMessage(lines: ResolvedLine[], total: number) {
    const items = lines
        .map(
            (l) =>
                `• ${l.quantity} x ${l.product.name} (${l.product.variantType}: ${l.variant.label}) · ${unitLabel(l.product, l.unit)} · ${formatPrice(l.subtotal)}`,
        )
        .join('\n');
    return `¡Hola ${STORE.name}! Quiero hacer el siguiente pedido:\n\n${items}\n\n*Total: ${formatPrice(total)}*`;
}

export function whatsappUrl(message: string) {
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export async function downloadQuotePdf(lines: ResolvedLine[], total: number) {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const left = 15;
    const right = 195;
    const date = new Date();

    doc.setFillColor(36, 92, 64);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text(STORE.name, left, 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`${STORE.legalName} · RUC ${STORE.ruc} · ${STORE.address}`, left, 22);

    doc.setTextColor(30, 40, 35);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('Cotización', left, 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
        `Fecha: ${date.toLocaleDateString('es-PE')} ${date.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`,
        right,
        42,
        { align: 'right' },
    );

    const cols = { product: left, unit: 112, qty: 145, price: 168, subtotal: right };
    let y = 52;
    const header = () => {
        doc.setFillColor(238, 243, 238);
        doc.rect(left, y - 5, right - left, 8, 'F');
        doc.setFont('helvetica', 'bold');
        doc.text('Producto', cols.product + 2, y);
        doc.text('Presentación', cols.unit, y);
        doc.text('Cant.', cols.qty, y, { align: 'right' });
        doc.text('P. unit.', cols.price, y, { align: 'right' });
        doc.text('Subtotal', cols.subtotal - 2, y, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        y += 9;
    };
    header();

    for (const line of lines) {
        const name = doc.splitTextToSize(`${line.product.name} (${line.variant.label})`, 92) as string[];
        const height = name.length * 4.5 + 3;
        if (y + height > 270) {
            doc.addPage();
            y = 20;
            header();
        }
        doc.text(name, cols.product + 2, y);
        doc.text(unitLabel(line.product, line.unit), cols.unit, y);
        doc.text(String(line.quantity), cols.qty, y, { align: 'right' });
        doc.text(formatPrice(line.unitPrice), cols.price, y, { align: 'right' });
        doc.text(formatPrice(line.subtotal), cols.subtotal - 2, y, { align: 'right' });
        y += height;
        doc.setDrawColor(225, 230, 225);
        doc.line(left, y - 3, right, y - 3);
    }

    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Total: ${formatPrice(total)}`, right, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110, 120, 115);
    doc.text('Cotización referencial válida por 7 días, sujeta a disponibilidad de stock.', left, y + 10);
    doc.text(`Consultas por WhatsApp: +${WHATSAPP_NUMBER}`, left, y + 14);

    doc.save(`cotizacion-${date.toISOString().slice(0, 10)}.pdf`);
}
