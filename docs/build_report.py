"""Turns docs/PROJECT_DOCUMENTATION.md into docs/PROJECT_DOCUMENTATION.docx, with all SQL scripts as appendix.

    pip install python-docx
    python docs/build_report.py

Open the result in Word and press F9 in the table of contents if page numbers are missing.
"""
import re
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

DOCS = Path(__file__).resolve().parent
SCRIPTS = DOCS.parent / "database" / "scripts"
INK, BLUE, MUTED = RGBColor(0x12, 0x1B, 0x2C), RGBColor(0x1A, 0x5A, 0xA8), RGBColor(0x46, 0x54, 0x6C)
INLINE = re.compile(r"(\*\*.+?\*\*|`.+?`|\[.+?\]\(.+?\))")


def element(tag: str, **attributes: str):
    item = OxmlElement(tag)
    for name, value in attributes.items():
        item.set(qn(f"w:{name}"), value)
    return item


def field(paragraph, instruction: str) -> None:
    for kind in ("begin", None, "separate", "end"):
        run = paragraph.add_run()
        if kind:
            run._r.append(element("w:fldChar", fldCharType=kind))
        else:
            text = element("w:instrText")
            text.set(qn("xml:space"), "preserve")
            text.text = instruction
            run._r.append(text)


def write(paragraph, text: str) -> None:
    for part in INLINE.split(text):
        if part.startswith("**"):
            start = len(paragraph.runs)
            write(paragraph, part[2:-2])
            for run in paragraph.runs[start:]:
                run.bold = True
        elif part.startswith("`"):
            run = paragraph.add_run(part[1:-1])
            run.font.name, run.font.size = "Consolas", Pt(9.5)
        elif part.startswith("["):
            paragraph.add_run(re.match(r"\[(.+?)\]", part)[1])
        elif part:
            paragraph.add_run(part)


def code(doc, lines: list[str], size: float = 8.5) -> None:
    paragraph = doc.add_paragraph(style="Code")
    for number, line in enumerate(lines):
        run = paragraph.add_run(line)
        run.font.size = Pt(size)
        if number < len(lines) - 1:
            run.add_break()


def table(doc, rows: list[list[str]]) -> None:
    header, body = rows[0], rows[1:]
    if not any(header):
        header, body = None, body
    grid = doc.add_table(rows=0, cols=len(rows[0]))
    grid.style = "Table Grid"
    grid.autofit = False
    # Short columns such as numbers get less room than text.
    longest = [min(max(len(row[column]) for row in rows), 60) + 6 for column in range(len(rows[0]))]
    widths = [Cm(16.4 * length / sum(longest)) for length in longest]
    for index, row in enumerate(([header] if header else []) + body):
        line = grid.add_row()
        line._tr.get_or_add_trPr().append(element("w:cantSplit"))
        if header and index == 0:
            line._tr.get_or_add_trPr().append(element("w:tblHeader"))
        for cell, text, width in zip(line.cells, row, widths, strict=True):
            cell.width = width
            paragraph = cell.paragraphs[0]
            paragraph.paragraph_format.keep_with_next = index < 2
            paragraph.paragraph_format.space_after = paragraph.paragraph_format.space_before = Pt(2)
            write(paragraph, text)
            for run in paragraph.runs:
                run.font.size = Pt(9.5)
                run.bold = run.bold or (header is not None and index == 0)
            if header and index == 0:
                cell._tc.get_or_add_tcPr().append(element("w:shd", val="clear", color="auto", fill="E2EDFA"))
    doc.add_paragraph().paragraph_format.space_after = Pt(4)


def setup() -> Document:
    doc = Document()
    page = doc.sections[0]
    page.page_width, page.page_height = Cm(21), Cm(29.7)
    page.left_margin = page.right_margin = page.top_margin = page.bottom_margin = Cm(2.3)
    page.different_first_page_header_footer = True
    normal = doc.styles["Normal"]
    normal.font.name, normal.font.size, normal.font.color.rgb = "Calibri", Pt(11), INK
    normal.paragraph_format.space_after = Pt(7)
    for level, size in ((1, 18), (2, 14), (3, 12)):
        style = doc.styles[f"Heading {level}"]
        style.font.name, style.font.size, style.font.bold, style.font.color.rgb = "Calibri", Pt(size), True, BLUE
        for name in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
            style.element.rPr.rFonts.attrib.pop(qn(f"w:{name}"), None)
        style.paragraph_format.space_before, style.paragraph_format.space_after = Pt(18 if level == 1 else 12), Pt(6)
    style = doc.styles.add_style("Code", 1)
    style.font.name = "Consolas"
    style.paragraph_format.space_after = Pt(8)
    # The schema wants the shading before the spacing.
    style.element.get_or_add_pPr().insert(0, element("w:shd", val="clear", color="auto", fill="F3F5F9"))
    doc.settings.element.find(qn("w:zoom")).set(qn("w:percent"), "100")
    footer = page.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    footer.add_run("GraphSentinel  ")
    field(footer, "PAGE")
    return doc


def body(doc, text: str) -> None:
    lines, i, first = text.splitlines(), 0, True
    while i < len(lines):
        line = lines[i]
        if line.startswith("```"):
            kind, block = line[3:], []
            while not lines[i := i + 1].startswith("```"):
                block.append(lines[i])
            if kind == "mermaid":
                picture = DOCS / "diagrams" / ("architecture.png" if "Browser" in block[1] else "graph_model.png")
                doc.add_picture(str(picture), **({"width": Cm(16.4)} if "arch" in picture.name else {"height": Cm(10.5)}))
                doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
            else:
                code(doc, block)
        elif line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                cells = [cell.strip() for cell in lines[i].strip("|").split("|")]
                if not all(re.fullmatch(r":?-+:?", cell) for cell in cells):
                    rows.append(cells)
                i += 1
            table(doc, rows)
            continue
        elif match := re.match(r"!\[(.*?)\]\((.+?)\)", line):
            doc.add_picture(str(DOCS / match[2]), width=Cm(16.4))
            doc.paragraphs[-1].paragraph_format.keep_with_next = True
            caption = doc.add_paragraph()
            run = caption.add_run(match[1])
            run.italic, run.font.size, run.font.color.rgb = True, Pt(9.5), MUTED
        elif match := re.match(r"(#+) (.+)", line):
            if match[1] == "#":
                for _ in range(6):
                    doc.add_paragraph()
                title = doc.add_paragraph()
                run = title.add_run(match[2])
                run.bold, run.font.size, run.font.color.rgb = True, Pt(32), BLUE
            else:
                if match[2] == "Abstract":
                    doc.add_page_break()
                doc.add_heading(match[2], len(match[1]) - 1)
        elif match := re.match(r"(\d+)\. (.+)", line):
            paragraph = doc.add_paragraph()
            paragraph.paragraph_format.left_indent, paragraph.paragraph_format.first_line_indent = Cm(0.9), Cm(-0.7)
            paragraph.paragraph_format.space_after = Pt(4)
            write(paragraph, f"{match[1]}.  {match[2]}")
        elif line.startswith("- "):
            paragraph = doc.add_paragraph(style="List Bullet")
            paragraph.paragraph_format.space_after = Pt(4)
            write(paragraph, line[2:])
        elif line.strip():
            write(doc.add_paragraph(), line)
        if line.startswith("A risk score marks") or (first and line.startswith("All data is invented")):
            first = False
            doc.add_page_break()
            doc.add_heading("Table of contents", 1)
            field(doc.add_paragraph(), 'TOC \\o "1-2" \\h \\z \\u')
            doc.add_page_break()
        i += 1


def main() -> None:
    doc = setup()
    body(doc, (DOCS / "PROJECT_DOCUMENTATION.md").read_text(encoding="utf-8"))
    for script in sorted(SCRIPTS.glob("*.sql")):
        doc.add_page_break()
        doc.add_heading(script.name, 2)
        code(doc, script.read_text(encoding="utf-8").splitlines(), 7)
    doc.core_properties.title, doc.core_properties.author = "Financial Fraud Detection and Investigation System", ""
    doc.save(DOCS / "PROJECT_DOCUMENTATION.docx")


if __name__ == "__main__":
    main()
