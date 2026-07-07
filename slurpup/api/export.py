
import io
import frappe
from frappe import _
from typing import List, Dict

# Excel
from openpyxl import Workbook
from openpyxl.utils import get_column_letter
from openpyxl.styles import Alignment, Font

# PDF
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.pagesizes import landscape, A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet


@frappe.whitelist()
def delivery(date: str = None, deliveryagent: str = None, filetype: str = "excel"):
    """Export delivery report in Excel or PDF."""
    if not date:
        frappe.throw(_("Parameter 'date' is required (yyyy-mm-dd)."))

    if deliveryagent is None:
        frappe.throw(_("Parameter 'deliveryagent' is required (use 'all')."))

    filetype = (filetype or "excel").lower()
    if filetype not in {"excel", "pdf"}:
        frappe.throw(_("Invalid filetype. Use 'excel' or 'pdf'."))

    apply_agent = deliveryagent.lower() != "all"
    filters = {"date": date}
    if apply_agent:
        filters["deliveryagent"] = deliveryagent

    deliveries = frappe.get_all(
        "Delivery",
        filters=filters,
        fields=["customer", "deliveryagent"],
        order_by="customer",
    )

    grouped: Dict[str, Dict] = {}
    customer_names: set = set()

    for d in deliveries:
        cust = d.get("customer") or ""
        customer_names.add(cust)
        entry = grouped.setdefault(cust, {"agents": set()})
        agent = (d.get("deliveryagent") or "").strip()
        if agent:
            entry["agents"].add(agent)

    customer_info_map: Dict[str, Dict] = {}
    if customer_names:
        rows = frappe.get_all(
            "Customers",
            filters=[["name", "in", list(customer_names)]],
            fields=["name", "name1", "phone_no", "address"],
        )
        for r in rows:
            customer_info_map[r["name"]] = {
                "name1": r.get("name1") or "",
                "phone_no": r.get("phone_no") or "",
                "address": r.get("address") or "",
            }

    headers = ["Customer Name", "Mobile No", "Address", "Delivery Agent"]
    table_rows: List[List[str]] = []

    for cust in sorted(grouped.keys()):
        info = customer_info_map.get(cust, {"name1": "", "phone_no": "", "address": ""})
        agents = ", ".join(sorted(grouped[cust]["agents"])) if grouped[cust]["agents"] else ""
        table_rows.append([info["name1"], info["phone_no"], info["address"], agents])

    count = len(table_rows)

    if filetype == "excel":
        return _export_xlsx(date, count, headers, table_rows)
    else:
        return _export_pdf(date, count, headers, table_rows)


def _export_xlsx(date, count, headers, table_rows):
    wb = Workbook()
    ws = wb.active
    ws.title = "Delivery Report"

    cell = ws.cell(row=1, column=1, value=f"Delivery report for {date}")
    cell.font = Font(size=18, bold=True, color="8B0000")
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=4)

    cell2 = ws.cell(row=2, column=1, value=f"{count} Deliveries.")
    cell2.font = Font(size=14, bold=True, color="8B0000")
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=4)

    header_row = 4
    for col, h in enumerate(headers, start=1):
        c = ws.cell(row=header_row, column=col, value=h)
        c.font = Font(bold=True)
        c.alignment = Alignment(wrap_text=True)

    for row_idx, row in enumerate(table_rows, start=header_row + 1):
        for col_idx, value in enumerate(row, start=1):
            c = ws.cell(row=row_idx, column=col_idx, value=value)
            c.alignment = Alignment(wrap_text=True, vertical="top")

    for idx, w in enumerate([25, 18, 40, 20], start=1):
        ws.column_dimensions[get_column_letter(idx)].width = w

    output = io.BytesIO()
    wb.save(output)

    frappe.local.response.filename = f"Delivery_Report_{date}.xlsx"
    frappe.local.response.filecontent = output.getvalue()
    frappe.local.response.type = "download"


def _export_pdf(date, count, headers, table_rows):
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=20, rightMargin=20,
        topMargin=20, bottomMargin=20,
    )

    styles = getSampleStyleSheet()
    title_big = styles["Heading1"]
    title_big.fontSize = 18
    title_big.leading = 22
    title_big.textColor = colors.HexColor("#8B0000")
    title_big.alignment = 0

    title_small = styles["Heading3"]
    title_small.fontSize = 14
    title_small.leading = 18
    title_small.textColor = colors.HexColor("#8B0000")
    title_small.alignment = 0

    wrap_style = styles["BodyText"]
    wrap_style.fontSize = 9
    wrap_style.leading = 11
    wrap_style.wordWrap = "CJK"

    story = [
        Paragraph(f"Delivery report for {date}", title_big),
        Paragraph(f"{count} Deliveries.", title_small),
        Spacer(1, 18),
    ]

    data = [[Paragraph(h, wrap_style) for h in headers]]
    for row in table_rows:
        data.append([Paragraph(str(cell or ""), wrap_style) for cell in row])

    page_width, _ = landscape(A4)
    usable_width = page_width - 40
    weights = [1.2, 0.9, 2.5, 1.0]
    total = sum(weights)
    col_widths = [(w / total) * usable_width for w in weights]

    table = Table(data, colWidths=col_widths, repeatRows=1)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#B86C59")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (0, 0), (-1, -1), "LEFT"),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.25, colors.grey),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.whitesmoke, colors.lightgrey]),
    ]))
    story.append(table)
    doc.build(story)

    frappe.local.response.filename = f"Delivery_Report_{date}.pdf"
    frappe.local.response.filecontent = buffer.getvalue()
    frappe.local.response.type = "download"
