"""
PDF Crisis Report generator using ReportLab (pure Python, works on Windows
without GTK or external system binaries).
"""

from io import BytesIO
from datetime import datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    HRFlowable,
)


def build_crisis_pdf(incidents, resources, allocations, db_mode, ai_mode):
    """Generates a styled PDF briefing and returns it as a BytesIO buffer."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=1.5 * cm,
        rightMargin=1.5 * cm,
        topMargin=1.5 * cm,
        bottomMargin=1.5 * cm,
        title="AI Crisis Intelligence & Master Strategy Report",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "CmdTitle",
        parent=styles["Heading1"],
        fontSize=16,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=4,
    )
    h2_style = ParagraphStyle(
        "CmdH2",
        parent=styles["Heading2"],
        fontSize=11.5,
        textColor=colors.HexColor("#0369a1"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "CmdBody",
        parent=styles["Normal"],
        fontSize=8.8,
        leading=12,
        textColor=colors.HexColor("#1e293b"),
    )
    small_style = ParagraphStyle(
        "CmdSmall",
        parent=styles["Normal"],
        fontSize=7.8,
        leading=10,
        textColor=colors.HexColor("#475569"),
    )

    active = [i for i in incidents if i.get("status") != "Resolved"]
    high_count = sum(1 for i in active if i.get("severity") == "High")
    total_affected = sum(int(i.get("people_affected", 0)) for i in active)
    low_stock_count = sum(1 for r in resources if r.get("is_low_stock"))
    ranked = sorted(active, key=lambda x: x.get("priority_score", 0), reverse=True)

    story = [
        Paragraph("AI Crisis Intelligence &amp; Master Strategy", title_style),
        Paragraph(
            f"<b>Executive Situation Report</b> &nbsp;|&nbsp; DEMO / SIMULATED DATA &nbsp;|&nbsp; "
            f"Generated: {datetime.now().strftime('%d %b %Y, %H:%M IST')} &nbsp;|&nbsp; "
            f"Backend: {db_mode.upper()} / {ai_mode.upper()}",
            small_style,
        ),
        Spacer(1, 6),
        HRFlowable(width="100%", thickness=1, color=colors.HexColor("#0284c7")),
        Spacer(1, 4),
        Paragraph(
            "Team Mindmesh (BW03) — Khushi Singh (Team Lead) &middot; Shreya Singh (Team Member)",
            small_style,
        ),
        Spacer(1, 8),
    ]

    # KPI Summary Strip
    kpi_table = Table(
        [
            ["Active Incidents", "High-Risk Zones", "People Affected", "Low-Stock Alerts"],
            [str(len(active)), str(high_count), f"{total_affected:,}", str(low_stock_count)],
        ],
        colWidths=[4.5 * cm] * 4,
    )
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#f1f5f9")),
                ("TEXTCOLOR", (1, 1), (1, 1), colors.HexColor("#b91c1c")),
                ("TEXTCOLOR", (3, 1), (3, 1), colors.HexColor("#b45309")),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 8.5),
                ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 1), (-1, 1), 13),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
            ]
        )
    )
    story.append(kpi_table)

    # Section 1: Priority Ranked Incidents
    story.append(Paragraph("1. Priority-Ranked Active Incidents", h2_style))
    inc_rows = [["#", "Area / Incident", "Type", "Risk", "Affected", "Score"]]
    for idx, i in enumerate(ranked, start=1):
        inc_rows.append(
            [
                str(idx),
                Paragraph(f"<b>{i['area']}</b><br/>{i['title']}", small_style),
                i["incident_type"],
                i["severity"],
                f"{int(i['people_affected']):,}",
                f"{i['priority_score']}/100",
            ]
        )
    inc_table = Table(
        inc_rows,
        colWidths=[0.9 * cm, 7.2 * cm, 2.3 * cm, 2.0 * cm, 2.4 * cm, 2.2 * cm],
        repeatRows=1,
    )
    inc_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(inc_table)

    # Section 2: AI Situation Briefs
    story.append(Paragraph("2. AI Analysis &amp; Risk Detection Notes", h2_style))
    for i in ranked:
        src = "Gemini AI" if i.get("ai_source") == "gemini" else "Rule-Based Fallback"
        story.append(
            Paragraph(
                f"<b>{i['title']} ({i['severity']} Risk | {src})</b> — "
                f"{i.get('ai_summary') or 'Pending analysis.'} "
                f"<i>Reason: {i.get('risk_reason') or 'Rule evaluated.'}</i>",
                body_style,
            )
        )
        story.append(Spacer(1, 5))

    # Section 3: Resource Inventory
    story.append(Paragraph("3. Relief Resource Inventory", h2_style))
    res_rows = [["Resource", "Category", "Available / Total", "Threshold", "Status", "Staging Location"]]
    for r in resources:
        res_rows.append(
            [
                r["name"],
                r["category"],
                f"{r['available_quantity']:,} / {r['total_quantity']:,} {r['unit']}",
                str(r["low_stock_threshold"]),
                "LOW STOCK" if r.get("is_low_stock") else "OK",
                r["location"],
            ]
        )
    res_table = Table(
        res_rows,
        colWidths=[4.2 * cm, 2.3 * cm, 3.2 * cm, 1.8 * cm, 2.0 * cm, 3.5 * cm],
        repeatRows=1,
    )
    res_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 7.6),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(res_table)

    # Section 4: Approved Allocations Log
    story.append(Paragraph("4. Authority-Approved Resource Allocations", h2_style))
    if allocations:
        alloc_rows = [["Incident", "Resource", "Quantity", "Approved By", "Notes"]]
        for a in allocations[:15]:
            alloc_rows.append(
                [
                    Paragraph(str(a.get("incident_title", "")), small_style),
                    str(a.get("resource_name", "")),
                    f"{a.get('quantity_allocated', 0):,} {a.get('unit', '')}",
                    str(a.get("allocated_by", "")),
                    Paragraph(str(a.get("notes") or "—"), small_style),
                ]
            )
        alloc_table = Table(
            alloc_rows,
            colWidths=[4.6 * cm, 3.8 * cm, 2.2 * cm, 2.9 * cm, 3.5 * cm],
            repeatRows=1,
        )
        alloc_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(alloc_table)
    else:
        story.append(Paragraph("No approved allocations logged in this reporting period.", body_style))

    story.append(Spacer(1, 14))
    story.append(
        Paragraph(
            "Disclaimer: Initial Mumbai incidents and inventory quantities are simulated for academic/demo purposes. "
            "All resource dispatches require explicit authority approval.",
            small_style,
        )
    )

    doc.build(story)
    buffer.seek(0)
    return buffer
