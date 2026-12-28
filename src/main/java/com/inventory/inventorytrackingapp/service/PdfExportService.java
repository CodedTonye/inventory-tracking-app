package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.Sale;
import com.inventory.inventorytrackingapp.data.entity.SaleItem;
import com.inventory.inventorytrackingapp.data.entity.SalePayment;
import com.inventory.inventorytrackingapp.data.entity.StockMovement;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.SaleRepository;
import com.inventory.inventorytrackingapp.data.repository.StockMovementRepository;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Generates branded PDF exports (Inventory report, Stock Ledger, and Sales Receipts). */
@Service
@Transactional(readOnly = true)
public class PdfExportService {

    private static final Color FOREST = new Color(11, 79, 58);
    private static final Color FOREST_DARK = new Color(7, 55, 40);
    private static final Color SAGE_TINT = new Color(241, 247, 244);
    private static final Color BORDER_GRAY = new Color(212, 225, 218);
    private static final Color GOLD = new Color(200, 138, 34);
    private static final Color TERRACOTTA = new Color(186, 54, 45);
    private static final Color INK = new Color(16, 32, 25);
    private static final Color MUTED = new Color(90, 114, 103);

    private static final Font FONT_BRAND = new Font(Font.HELVETICA, 18, Font.BOLD, Color.WHITE);
    private static final Font FONT_SUBTITLE = new Font(Font.HELVETICA, 10, Font.NORMAL, new Color(213, 238, 227));
    private static final Font FONT_META = new Font(Font.HELVETICA, 8.5f, Font.NORMAL, new Color(213, 238, 227));
    private static final Font FONT_SECTION = new Font(Font.HELVETICA, 10.5f, Font.BOLD, FOREST_DARK);
    private static final Font FONT_TH = new Font(Font.HELVETICA, 8.5f, Font.BOLD, Color.WHITE);
    private static final Font FONT_CELL = new Font(Font.HELVETICA, 8.5f, Font.NORMAL, INK);
    private static final Font FONT_CELL_BOLD = new Font(Font.HELVETICA, 8.5f, Font.BOLD, INK);
    private static final Font FONT_KPI_LABEL = new Font(Font.HELVETICA, 7.5f, Font.BOLD, MUTED);
    private static final Font FONT_KPI_VAL = new Font(Font.HELVETICA, 12.5f, Font.BOLD, FOREST_DARK);
    private static final Font FONT_FOOTER = new Font(Font.HELVETICA, 8f, Font.ITALIC, MUTED);

    private static final DateTimeFormatter DT_FMT = DateTimeFormatter.ofPattern("MMM dd, yyyy HH:mm");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("MMM dd, yyyy");

    private final BusinessRepository businesses;
    private final ProductRepository products;
    private final StockMovementRepository movements;
    private final SaleRepository sales;
    private final CurrentUser currentUser;

    public PdfExportService(BusinessRepository businesses, ProductRepository products,
                            StockMovementRepository movements, SaleRepository sales, CurrentUser currentUser) {
        this.businesses = businesses;
        this.products = products;
        this.movements = movements;
        this.sales = sales;
        this.currentUser = currentUser;
    }

    /** Generates a styled landscape Inventory Valuation & Expiry PDF with the business name as header. */
    public byte[] exportInventoryPdf() {
        Long bid = currentUser.businessId();
        Business business = findBusiness(bid);
        ZoneId zone = ZoneId.of(business.getTimezone());
        LocalDate today = LocalDate.now(zone);
        BigDecimal defaultPct = business.getDefaultLowStockPct();
        List<Product> list = products.findByBusinessIdAndActiveTrueOrderByName(bid);

        BigDecimal totalValue = list.stream()
                .map(p -> p.getCostPrice().multiply(BigDecimal.valueOf(p.getQuantityOnHand())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long totalUnits = list.stream().mapToLong(Product::getQuantityOnHand).sum();
        long lowCount = list.stream().filter(p -> p.isLowStock(defaultPct)).count();
        long expiringCount = list.stream().filter(p -> p.needsExpiryAlert(today)).count();

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4.rotate(), 28, 28, 28, 32);
            PdfWriter.getInstance(doc, out);
            doc.open();

            addHeaderBanner(doc, business.getName(), "Inventory Valuation & Stock Report",
                    "Generated " + DT_FMT.format(Instant.now().atZone(zone)) + " (" + business.getTimezone() + ")  •  Currency: " + business.getCurrency());

            // KPI strip
            PdfPTable kpi = new PdfPTable(4);
            kpi.setWidthPercentage(100);
            kpi.setSpacingBefore(12);
            kpi.setSpacingAfter(14);
            kpi.addCell(kpiCell("ACTIVE PRODUCTS", String.valueOf(list.size()), FOREST_DARK));
            kpi.addCell(kpiCell("TOTAL UNITS IN STOCK", String.valueOf(totalUnits), FOREST_DARK));
            kpi.addCell(kpiCell("STOCK VALUATION", money(totalValue, business.getCurrency()), FOREST));
            kpi.addCell(kpiCell("LOW STOCK / EXPIRING (<=1Y)", lowCount + " / " + expiringCount,
                    (lowCount > 0 || expiringCount > 0) ? GOLD : FOREST));
            doc.add(kpi);

            // Product table
            PdfPTable table = new PdfPTable(new float[] {1.4f, 2.6f, 1.4f, 0.9f, 1.2f, 1.2f, 0.9f, 1.4f, 1.3f, 1.3f});
            table.setWidthPercentage(100);
            table.setHeaderRows(1);
            String[] headers = {"SKU", "Product", "Category", "Unit", "Cost", "Selling", "Qty", "Stock Value", "Expiry", "Status"};
            for (int i = 0; i < headers.length; i++) {
                int align = (i >= 4 && i <= 7) ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT;
                table.addCell(headerCell(headers[i], align));
            }

            boolean alt = false;
            for (Product p : list) {
                Color bg = alt ? SAGE_TINT : Color.WHITE;
                alt = !alt;
                BigDecimal val = p.getCostPrice().multiply(BigDecimal.valueOf(p.getQuantityOnHand()));
                String status;
                Color statusColor;
                if (p.isExpired(today)) {
                    status = "EXPIRED";
                    statusColor = TERRACOTTA;
                } else if (p.getQuantityOnHand() == 0) {
                    status = "OUT OF STOCK";
                    statusColor = TERRACOTTA;
                } else if (p.isExpiringSoon(today)) {
                    status = "EXPIRING SOON";
                    statusColor = GOLD;
                } else if (p.isLowStock(defaultPct)) {
                    status = "LOW STOCK";
                    statusColor = GOLD;
                } else {
                    status = "HEALTHY";
                    statusColor = FOREST;
                }

                table.addCell(bodyCell(p.getSku(), Element.ALIGN_LEFT, bg, FONT_CELL));
                table.addCell(bodyCell(p.getName(), Element.ALIGN_LEFT, bg, FONT_CELL_BOLD));
                table.addCell(bodyCell(p.getCategory() != null ? p.getCategory() : "—", Element.ALIGN_LEFT, bg, FONT_CELL));
                table.addCell(bodyCell(p.getUnit(), Element.ALIGN_LEFT, bg, FONT_CELL));
                table.addCell(bodyCell(money(p.getCostPrice(), business.getCurrency()), Element.ALIGN_RIGHT, bg, FONT_CELL));
                table.addCell(bodyCell(money(p.getSellingPrice(), business.getCurrency()), Element.ALIGN_RIGHT, bg, FONT_CELL));
                table.addCell(bodyCell(String.valueOf(p.getQuantityOnHand()), Element.ALIGN_RIGHT, bg, FONT_CELL_BOLD));
                table.addCell(bodyCell(money(val, business.getCurrency()), Element.ALIGN_RIGHT, bg, FONT_CELL_BOLD));
                table.addCell(bodyCell(p.getExpiryDate() != null ? DATE_FMT.format(p.getExpiryDate()) : "—", Element.ALIGN_LEFT, bg, FONT_CELL));
                table.addCell(bodyCell(status, Element.ALIGN_LEFT, bg, new Font(Font.HELVETICA, 8f, Font.BOLD, statusColor)));
            }
            doc.add(table);

            addFooter(doc, business.getName());
            doc.close();
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Could not generate inventory PDF", ex);
        }
    }

    /** Generates a styled Stock Movement Ledger PDF with the business name as header. */
    public byte[] exportMovementsPdf(Long productId, MovementType type, Instant from, Instant to) {
        Long bid = currentUser.businessId();
        Business business = findBusiness(bid);
        ZoneId zone = ZoneId.of(business.getTimezone());
        List<StockMovement> list = movements.findForExport(
                bid, productId, type, from, to, PageRequest.of(0, 2000));
        Set<Long> movementProductIds = list.stream()
                .map(StockMovement::getProductId)
                .collect(Collectors.toSet());
        Map<Long, Product> productMap = movementProductIds.isEmpty()
                ? Map.of()
                : products.findByBusinessIdAndIdIn(bid, movementProductIds).stream()
                        .collect(Collectors.toMap(Product::getId, Function.identity(), (a, b) -> a));

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4.rotate(), 28, 28, 28, 32);
            PdfWriter.getInstance(doc, out);
            doc.open();

            addHeaderBanner(doc, business.getName(), "Auditable Stock Movement Ledger",
                    "Generated " + DT_FMT.format(Instant.now().atZone(zone)) + "  •  Showing " + list.size() + " movement(s)");

            PdfPTable table = new PdfPTable(new float[] {1.6f, 2.5f, 1.2f, 1.0f, 1.0f, 1.4f, 2.3f});
            table.setWidthPercentage(100);
            table.setSpacingBefore(14);
            table.setHeaderRows(1);
            String[] headers = {"Date / Time", "Product", "Type", "Change", "Balance", "Reference", "Reason"};
            for (int i = 0; i < headers.length; i++) {
                int align = (i == 3 || i == 4) ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT;
                table.addCell(headerCell(headers[i], align));
            }

            boolean alt = false;
            for (StockMovement m : list) {
                Color bg = alt ? SAGE_TINT : Color.WHITE;
                alt = !alt;
                Product p = productMap.get(m.getProductId());
                String prodLabel = p != null ? p.getName() + " (" + p.getSku() + ")" : "Product #" + m.getProductId();
                String changeText = m.getQuantityChange() > 0 ? "+" + m.getQuantityChange() : String.valueOf(m.getQuantityChange());
                Font changeFont = new Font(Font.HELVETICA, 8.5f, Font.BOLD, m.getQuantityChange() > 0 ? FOREST : TERRACOTTA);
                String ref = m.getReferenceType() != null
                        ? m.getReferenceType() + (m.getReferenceId() != null ? " #" + m.getReferenceId() : "")
                        : "—";

                table.addCell(bodyCell(m.getCreatedAt() != null ? DT_FMT.format(m.getCreatedAt().atZone(zone)) : "—", Element.ALIGN_LEFT, bg, FONT_CELL));
                table.addCell(bodyCell(prodLabel, Element.ALIGN_LEFT, bg, FONT_CELL_BOLD));
                table.addCell(bodyCell(m.getType().name(), Element.ALIGN_LEFT, bg, FONT_CELL));
                table.addCell(bodyCell(changeText, Element.ALIGN_RIGHT, bg, changeFont));
                table.addCell(bodyCell(String.valueOf(m.getQuantityAfter()), Element.ALIGN_RIGHT, bg, FONT_CELL_BOLD));
                table.addCell(bodyCell(ref, Element.ALIGN_LEFT, bg, FONT_CELL));
                table.addCell(bodyCell(m.getReason() != null ? m.getReason() : "—", Element.ALIGN_LEFT, bg, FONT_CELL));
            }
            doc.add(table);

            addFooter(doc, business.getName());
            doc.close();
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Could not generate stock ledger PDF", ex);
        }
    }

    /**
     * Generates a well-designed Sales Receipt PDF containing business header, buyer name,
     * products with units, discount (if any), net total, payments, and balance.
     */
    public byte[] exportSaleReceiptPdf(Long saleId) {
        Long bid = currentUser.businessId();
        Business business = findBusiness(bid);
        Sale sale = sales.findByIdAndBusinessId(saleId, bid)
                .orElseThrow(() -> new NotFoundException("Sale", saleId));
        ZoneId zone = ZoneId.of(business.getTimezone());
        String cur = business.getCurrency();

        Set<Long> productIds = sale.getItems().stream().map(SaleItem::getProductId).collect(Collectors.toSet());
        Map<Long, String> unitByProductId = products.findByBusinessIdAndIdIn(bid, productIds).stream()
                .collect(Collectors.toMap(Product::getId, Product::getUnit, (a, b) -> a));

        BigDecimal subtotal = sale.getItems().stream()
                .map(SaleItem::lineTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4, 36, 36, 32, 36);
            PdfWriter.getInstance(doc, out);
            doc.open();

            addHeaderBanner(doc, business.getName(), "Official Sales Receipt",
                    "Receipt " + (sale.getReceiptNo() != null ? sale.getReceiptNo() : "#" + sale.getId())
                            + "  •  " + DT_FMT.format(sale.getSoldAt().atZone(zone))
                            + "  •  Status: " + sale.getStatus().name());

            // Buyer & Receipt info box
            PdfPTable meta = new PdfPTable(2);
            meta.setWidthPercentage(100);
            meta.setSpacingBefore(14);
            meta.setSpacingAfter(14);
            meta.addCell(kpiCell("BUYER / CUSTOMER",
                    sale.getCustomerName() != null ? sale.getCustomerName() : "Walk-in Customer", INK));
            meta.addCell(kpiCell("RECEIPT NUMBER",
                    (sale.getReceiptNo() != null ? sale.getReceiptNo() : "#" + sale.getId()) + "  (" + sale.getStatus().name() + ")",
                    FOREST_DARK));
            doc.add(meta);

            // Items table
            Paragraph itemsTitle = new Paragraph("Purchased Items", FONT_SECTION);
            itemsTitle.setSpacingAfter(6);
            doc.add(itemsTitle);

            PdfPTable table = new PdfPTable(new float[] {3.4f, 1.4f, 1.4f, 1.6f});
            table.setWidthPercentage(100);
            table.setHeaderRows(1);
            table.addCell(headerCell("Product", Element.ALIGN_LEFT));
            table.addCell(headerCell("Qty & Unit", Element.ALIGN_RIGHT));
            table.addCell(headerCell("Unit Price", Element.ALIGN_RIGHT));
            table.addCell(headerCell("Line Total", Element.ALIGN_RIGHT));

            boolean alt = false;
            for (SaleItem item : sale.getItems()) {
                Color bg = alt ? SAGE_TINT : Color.WHITE;
                alt = !alt;
                String unit = unitByProductId.getOrDefault(item.getProductId(), "unit");
                String qtyUnit = item.getQuantity() + " " + unit
                        + (item.getQtyReturned() > 0 ? " (" + item.getQtyReturned() + " ret.)" : "");
                table.addCell(bodyCell(item.getProductName(), Element.ALIGN_LEFT, bg, FONT_CELL_BOLD));
                table.addCell(bodyCell(qtyUnit, Element.ALIGN_RIGHT, bg, FONT_CELL));
                table.addCell(bodyCell(money(item.getUnitPrice(), cur), Element.ALIGN_RIGHT, bg, FONT_CELL));
                table.addCell(bodyCell(money(item.lineTotal(), cur), Element.ALIGN_RIGHT, bg, FONT_CELL_BOLD));
            }
            doc.add(table);

            // Totals breakdown aligned right
            PdfPTable totals = new PdfPTable(new float[] {2.4f, 1.4f});
            totals.setWidthPercentage(52);
            totals.setHorizontalAlignment(Element.ALIGN_RIGHT);
            totals.setSpacingBefore(14);
            addTotalRow(totals, "Subtotal", money(subtotal, cur), Color.WHITE, FONT_CELL, FONT_CELL_BOLD);
            if (sale.getDiscount().signum() > 0) {
                addTotalRow(totals, "Discount", "-" + money(sale.getDiscount(), cur), Color.WHITE,
                        new Font(Font.HELVETICA, 9f, Font.BOLD, GOLD),
                        new Font(Font.HELVETICA, 9f, Font.BOLD, GOLD));
            }
            addTotalRow(totals, "Net Total", money(sale.getTotal(), cur), FOREST,
                    new Font(Font.HELVETICA, 10f, Font.BOLD, Color.WHITE),
                    new Font(Font.HELVETICA, 10f, Font.BOLD, Color.WHITE));
            addTotalRow(totals, "Amount Paid", money(sale.getAmountPaid(), cur), SAGE_TINT,
                    FONT_CELL_BOLD, new Font(Font.HELVETICA, 9f, Font.BOLD, FOREST));
            if (sale.getRefundedAmount().signum() > 0) {
                addTotalRow(totals, "Refunded", money(sale.getRefundedAmount(), cur), Color.WHITE,
                        FONT_CELL, new Font(Font.HELVETICA, 9f, Font.BOLD, GOLD));
            }
            if (sale.balance().signum() > 0 && sale.getStatus().name().equals("COMPLETED")) {
                addTotalRow(totals, "Balance Due", money(sale.balance(), cur), Color.WHITE,
                        new Font(Font.HELVETICA, 9f, Font.BOLD, TERRACOTTA),
                        new Font(Font.HELVETICA, 9f, Font.BOLD, TERRACOTTA));
            }
            doc.add(totals);

            // Payment details section
            Paragraph payTitle = new Paragraph("Payment History", FONT_SECTION);
            payTitle.setSpacingBefore(16);
            payTitle.setSpacingAfter(6);
            doc.add(payTitle);

            if (sale.getPayments().isEmpty()) {
                Paragraph noPay = new Paragraph("No payments recorded yet (Credit Sale).", FONT_CELL);
                doc.add(noPay);
            } else {
                PdfPTable payTable = new PdfPTable(new float[] {2.0f, 1.5f, 1.5f});
                payTable.setWidthPercentage(100);
                payTable.addCell(headerCell("Payment Date", Element.ALIGN_LEFT));
                payTable.addCell(headerCell("Method", Element.ALIGN_LEFT));
                payTable.addCell(headerCell("Amount", Element.ALIGN_RIGHT));
                for (SalePayment p : sale.getPayments()) {
                    payTable.addCell(bodyCell(DT_FMT.format(p.getPaidAt().atZone(zone)), Element.ALIGN_LEFT, SAGE_TINT, FONT_CELL));
                    payTable.addCell(bodyCell(p.getMethod().name(), Element.ALIGN_LEFT, SAGE_TINT, FONT_CELL_BOLD));
                    payTable.addCell(bodyCell(money(p.getAmount(), cur), Element.ALIGN_RIGHT, SAGE_TINT, FONT_CELL_BOLD));
                }
                doc.add(payTable);
            }

            if (sale.getVoidReason() != null && !sale.getVoidReason().isBlank()) {
                Paragraph voidNote = new Paragraph("Void Reason: " + sale.getVoidReason(),
                        new Font(Font.HELVETICA, 9f, Font.BOLD, TERRACOTTA));
                voidNote.setSpacingBefore(10);
                doc.add(voidNote);
            }

            addFooter(doc, business.getName() + "  •  Thank you for your business!");
            doc.close();
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Could not generate receipt PDF", ex);
        }
    }

    private void addHeaderBanner(Document doc, String businessName, String subtitle, String meta) throws DocumentException {
        PdfPTable banner = new PdfPTable(1);
        banner.setWidthPercentage(100);

        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(FOREST);
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setPaddingTop(16);
        cell.setPaddingBottom(14);
        cell.setPaddingLeft(18);
        cell.setPaddingRight(18);

        Paragraph titleP = new Paragraph(businessName, FONT_BRAND);
        Paragraph subP = new Paragraph(subtitle, FONT_SUBTITLE);
        subP.setSpacingBefore(3);
        Paragraph metaP = new Paragraph(meta, FONT_META);
        metaP.setSpacingBefore(5);

        cell.addElement(titleP);
        cell.addElement(subP);
        cell.addElement(metaP);
        banner.addCell(cell);

        // Warm gold accent bar beneath banner
        PdfPCell goldBar = new PdfPCell(new Phrase(""));
        goldBar.setBackgroundColor(GOLD);
        goldBar.setBorder(Rectangle.NO_BORDER);
        goldBar.setFixedHeight(3.5f);
        banner.addCell(goldBar);

        doc.add(banner);
    }

    private PdfPCell kpiCell(String label, String value, Color valueColor) {
        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(SAGE_TINT);
        cell.setBorderColor(BORDER_GRAY);
        cell.setBorderWidth(0.75f);
        cell.setPadding(9);
        Paragraph l = new Paragraph(label, FONT_KPI_LABEL);
        Paragraph v = new Paragraph(value, new Font(Font.HELVETICA, 11.5f, Font.BOLD, valueColor));
        v.setSpacingBefore(3);
        cell.addElement(l);
        cell.addElement(v);
        return cell;
    }

    private PdfPCell headerCell(String text, int align) {
        PdfPCell cell = new PdfPCell(new Phrase(text, FONT_TH));
        cell.setBackgroundColor(FOREST_DARK);
        cell.setHorizontalAlignment(align);
        cell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        cell.setPaddingTop(7);
        cell.setPaddingBottom(7);
        cell.setPaddingLeft(7);
        cell.setPaddingRight(7);
        cell.setBorderColor(FOREST_DARK);
        return cell;
    }

    private PdfPCell bodyCell(String text, int align, Color bg, Font font) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setBackgroundColor(bg);
        cell.setHorizontalAlignment(align);
        cell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        cell.setPaddingTop(6);
        cell.setPaddingBottom(6);
        cell.setPaddingLeft(7);
        cell.setPaddingRight(7);
        cell.setBorderColor(BORDER_GRAY);
        cell.setBorderWidth(0.5f);
        return cell;
    }

    private void addTotalRow(PdfPTable table, String label, String value, Color bg, Font labelFont, Font valueFont) {
        PdfPCell c1 = new PdfPCell(new Phrase(label, labelFont));
        c1.setBackgroundColor(bg);
        c1.setPadding(6.5f);
        c1.setBorderColor(BORDER_GRAY);
        c1.setBorderWidth(0.5f);
        PdfPCell c2 = new PdfPCell(new Phrase(value, valueFont));
        c2.setBackgroundColor(bg);
        c2.setHorizontalAlignment(Element.ALIGN_RIGHT);
        c2.setPadding(6.5f);
        c2.setBorderColor(BORDER_GRAY);
        c2.setBorderWidth(0.5f);
        table.addCell(c1);
        table.addCell(c2);
    }

    private void addFooter(Document doc, String text) throws DocumentException {
        Paragraph p = new Paragraph(text + "  •  Generated by Inventory App", FONT_FOOTER);
        p.setAlignment(Element.ALIGN_CENTER);
        p.setSpacingBefore(18);
        doc.add(p);
    }

    private Business findBusiness(Long bid) {
        return businesses.findById(bid).orElseThrow(() -> new NotFoundException("Business", bid));
    }

    private static String money(BigDecimal amount, String currencyCode) {
        BigDecimal val = amount == null ? BigDecimal.ZERO : amount;
        DecimalFormat df = new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(Locale.US));
        return "NGN " + df.format(val);
    }
}
