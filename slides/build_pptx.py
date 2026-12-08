#!/usr/bin/env python3
"""
將 slides/advanced-vibe-coding-to-agents.md 與 slides/speaker_notes.md
編譯為 16:9 深色舞台風格 PowerPoint：slides/advanced-vibe-coding-to-agents.pptx
支援粗體金色高亮 (**...**)、行內程式碼薄荷綠高亮 (`...`)、表格、程式碼方塊與內嵌講者備忘稿。
"""

import re
from pathlib import Path
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE

HERE = Path(__file__).resolve().parent
MD_PATH = HERE / "advanced-vibe-coding-to-agents.md"
NOTES_PATH = HERE / "speaker_notes.md"
OUT_PATH = HERE / "advanced-vibe-coding-to-agents.pptx"

BG = RGBColor(0x1A, 0x1A, 0x2E)
ACCENT = RGBColor(0xE9, 0x45, 0x60)
TEAL = RGBColor(0x4E, 0xCC, 0xA3)
YELLOW = RGBColor(0xFF, 0xD4, 0x60)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
CODE_BG = RGBColor(0x16, 0x21, 0x3E)
GRAY = RGBColor(0xCC, 0xCC, 0xCC)
MUTED = RGBColor(0x88, 0x92, 0xB0)
BLUE = RGBColor(0x0F, 0x34, 0x60)

SLIDE_W, SLIDE_H = Inches(13.333), Inches(7.5)
FOOTER_TEXT = "穿戴裝置表演 Wearable Device Performance｜國立臺北藝術大學 新媒體藝術系｜劉士達"


def strip_md_plain(s: str) -> str:
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"`([^`]*)`", r"\1", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"\1", s)
    return s.strip()


def tokenize_inline(text: str, base_size: int, base_color=WHITE):
    """將含 **粗體** 與 `code` 的文字拆為具色彩與字型樣式的 runs。"""
    text = re.sub(r"<br\s*/?>", " ", text, flags=re.I)
    pattern = re.compile(r"(\*\*[^*]+\*\*|`[^`]+`)")
    tokens = []
    pos = 0
    for m in pattern.finditer(text):
        if m.start() > pos:
            tokens.append((text[pos:m.start()], base_size, base_color, False, False))
        chunk = m.group(0)
        if chunk.startswith("**"):
            tokens.append((chunk[2:-2], base_size, YELLOW, True, False))
        elif chunk.startswith("`"):
            tokens.append((chunk[1:-1], max(12, base_size - 1), TEAL, True, True))
        pos = m.end()
    if pos < len(text):
        tokens.append((text[pos:], base_size, base_color, False, False))
    return tokens or [("", base_size, base_color, False, False)]


def split_slides(md_text: str):
    lines = md_text.splitlines()
    i = 0
    if lines and lines[0].strip() == "---":
        j = 1
        while j < len(lines) and lines[j].strip() != "---":
            j += 1
        i = j + 1
    blocks, cur = [], []
    for ln in lines[i:]:
        if ln.strip() == "---":
            blocks.append("\n".join(cur))
            cur = []
        else:
            cur.append(ln)
    blocks.append("\n".join(cur))

    valid = []
    for b in blocks:
        cleaned = strip_md_plain(re.sub(r"<!--.*?-->", "", b, flags=re.S))
        if cleaned:
            valid.append(b)
    return valid


def parse_notes(notes_path: Path):
    notes_map = {}
    if not notes_path.exists():
        return notes_map
    raw = notes_path.read_text(encoding="utf-8")
    for m in re.finditer(r"###\s+S(\d{3})｜([^\n]*)\n(.*?)(?=\n###\s+S\d{3}|\Z)", raw, flags=re.S):
        notes_map[m.group(1)] = f"【{m.group(2).strip()}】\n" + m.group(3).strip()
    return notes_map


def parse_one_slide(raw_block: str):
    sid_match = re.search(r"slide_id:\s*\w+_S(\d{3})", raw_block)
    ctype_match = re.search(r"content_type:\s*([a-z_]+)", raw_block)
    sid = sid_match.group(1) if sid_match else None
    ctype = ctype_match.group(1) if ctype_match else "concept"

    body = re.sub(r"<!--.*?-->", "", raw_block, flags=re.S)
    code_block = None
    if "```" in body:
        segs = body.split("```")
        if len(segs) >= 3:
            c = re.sub(r"^[a-zA-Z0-9_-]*\n", "", segs[1])
            code_block = c.rstrip()
            body = segs[0] + "\n" + "\n".join(segs[2:])

    title = ""
    subtitle = ""
    items = []
    table_rows = []

    for ln in body.splitlines():
        hm = re.match(r"^(#{1,3})\s+(.*)", ln)
        if hm:
            lvl = len(hm.group(1))
            txt = hm.group(2).strip()
            if not title:
                title = txt
                if lvl == 1 and ctype not in ("title",):
                    ctype = "section"
            elif not subtitle and ctype in ("title", "section"):
                subtitle = txt
            else:
                items.append(("h3", txt))
            continue

        if re.match(r"^\s*\|", ln):
            if not re.match(r"^\s*\|[\s:|-]+\|\s*$", ln):
                table_rows.append(ln.strip())
        elif re.match(r"^\s*(?:[-*]|\d+\.)\s+", ln):
            indent = len(ln) - len(ln.lstrip())
            cleaned_li = re.sub(r"^\s*(?:[-*]|\d+\.)\s+", "", ln)
            num_m = re.match(r"^\s*(\d+\.)\s+", ln)
            prefix = (num_m.group(1) + " ") if num_m else ("  ◦ " if indent >= 2 else "• ")
            items.append(("li", (prefix, cleaned_li)))
        elif ln.strip().startswith(">"):
            items.append(("quote", ln.strip().lstrip(">").strip()))
        elif ln.strip():
            items.append(("p", ln.strip()))

    return {
        "sid": sid,
        "ctype": ctype,
        "title": title,
        "subtitle": subtitle,
        "items": items,
        "table_rows": table_rows,
        "code_block": code_block,
    }


def add_rect(slide, x, y, w, h, fill_rgb, border_rgb=None):
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h)
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_rgb
    if border_rgb:
        shape.line.color.rgb = border_rgb
        shape.line.width = Pt(1.2)
    else:
        shape.line.fill.background()
    shape.shadow.inherit = False
    return shape


def add_paragraphs(slide, x, y, w, h, paragraphs_spec, align=PP_ALIGN.LEFT):
    tb = slide.shapes.add_textbox(x, y, w, h)
    tf = tb.text_frame
    tf.word_wrap = True
    for idx, (runs, space_after) in enumerate(paragraphs_spec):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.alignment = align
        p.space_after = Pt(space_after)
        for txt, sz, col, bold, mono in runs:
            r = p.add_run()
            r.text = txt
            r.font.size = Pt(sz)
            r.font.color.rgb = col
            r.font.bold = bold
            r.font.name = "Consolas" if mono else "Microsoft JhengHei"
    return tb


def add_footer(slide, page_num: int, total_pages: int):
    add_paragraphs(
        slide,
        Inches(0.7),
        Inches(7.05),
        Inches(10.5),
        Inches(0.35),
        [([(FOOTER_TEXT, 10, MUTED, False, False)], 0)],
    )
    add_paragraphs(
        slide,
        Inches(11.3),
        Inches(7.05),
        Inches(1.35),
        Inches(0.35),
        [([(f"{page_num} / {total_pages}", 10, MUTED, True, False)], 0)],
        align=PP_ALIGN.RIGHT,
    )


def render_slide(prs, data, page_num: int, total_pages: int):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()

    ctype = data["ctype"]
    if ctype == "title":
        slide.background.fill.fore_color.rgb = BG
        add_rect(slide, Inches(0.8), Inches(1.3), Inches(11.73), Pt(4), ACCENT)
        add_paragraphs(
            slide,
            Inches(0.9),
            Inches(1.75),
            Inches(11.5),
            Inches(1.2),
            [([(strip_md_plain(data["title"]), 38, ACCENT, True, False)], 10)],
            align=PP_ALIGN.CENTER,
        )
        if data["subtitle"]:
            add_paragraphs(
                slide,
                Inches(0.9),
                Inches(2.85),
                Inches(11.5),
                Inches(0.9),
                [([(strip_md_plain(data["subtitle"]), 23, TEAL, True, False)], 8)],
                align=PP_ALIGN.CENTER,
            )
        p_specs = []
        for kind, val in data["items"]:
            p_specs.append((tokenize_inline(val if isinstance(val, str) else val[1], 17, WHITE), 8))
        if p_specs:
            add_paragraphs(slide, Inches(1.2), Inches(4.2), Inches(10.9), Inches(2.0), p_specs, align=PP_ALIGN.CENTER)
        add_footer(slide, page_num, total_pages)
        return slide

    if ctype == "section":
        slide.background.fill.fore_color.rgb = BLUE
        add_rect(slide, Inches(1.0), Inches(2.35), Inches(2.2), Pt(5), ACCENT)
        add_paragraphs(
            slide,
            Inches(1.0),
            Inches(2.6),
            Inches(11.3),
            Inches(1.1),
            [([(strip_md_plain(data["title"]), 42, WHITE, True, False)], 6)],
        )
        sub_lines = []
        if data["subtitle"]:
            sub_lines.append(([(strip_md_plain(data["subtitle"]), 26, YELLOW, True, False)], 8))
        for _, val in data["items"]:
            txt = val if isinstance(val, str) else val[1]
            sub_lines.append(([(strip_md_plain(txt), 20, TEAL, False, False)], 6))
        if sub_lines:
            add_paragraphs(slide, Inches(1.0), Inches(3.75), Inches(11.3), Inches(2.2), sub_lines)
        add_footer(slide, page_num, total_pages)
        return slide

    # 一般內容頁
    slide.background.fill.fore_color.rgb = BG
    add_paragraphs(
        slide,
        Inches(0.7),
        Inches(0.42),
        Inches(11.9),
        Inches(0.85),
        [([(strip_md_plain(data["title"]), 27, ACCENT, True, False)], 0)],
    )
    add_rect(slide, Inches(0.7), Inches(1.18), Inches(11.9), Pt(2.5), BLUE)

    cur_y = 1.38

    if data["code_block"]:
        c_lines = data["code_block"].splitlines()
        box_h = min(3.4, max(1.15, 0.25 * len(c_lines) + 0.32))
        add_rect(slide, Inches(0.7), Inches(cur_y), Inches(11.9), Inches(box_h), CODE_BG, border_rgb=BLUE)
        code_Font = 13 if len(c_lines) <= 9 else 11.5
        c_specs = [([(ln if ln else " ", code_Font, TEAL, False, True)], 2) for ln in c_lines]
        add_paragraphs(slide, Inches(0.92), Inches(cur_y + 0.14), Inches(11.45), Inches(box_h - 0.2), c_specs)
        cur_y += box_h + 0.18

    if data["table_rows"]:
        rows_cells = []
        for r in data["table_rows"]:
            cells = [c.strip() for c in r.split("|")[1:-1]]
            rows_cells.append(cells)
        n_rows = len(rows_cells)
        n_cols = max(len(c) for c in rows_cells)
        tbl_h = min(3.5, max(1.4, 0.55 * n_rows))
        tbl_shape = slide.shapes.add_table(
            n_rows, n_cols, Inches(0.7), Inches(cur_y), Inches(11.9), Inches(tbl_h)
        )
        tbl = tbl_shape.table
        for ri, row_data in enumerate(rows_cells):
            for ci in range(n_cols):
                cell = tbl.cell(ri, ci)
                raw_txt = strip_md_plain(row_data[ci]) if ci < len(row_data) else ""
                cell.text = raw_txt
                cell.fill.solid()
                cell.fill.fore_color.rgb = BLUE if ri == 0 else CODE_BG
                for p in cell.text_frame.paragraphs:
                    for run in p.runs:
                        run.font.name = "Microsoft JhengHei"
                        run.font.size = Pt(14 if ri == 0 else 13)
                        run.font.bold = ri == 0 or (ci == 0)
                        run.font.color.rgb = YELLOW if (ri > 0 and ci == 0) else WHITE
        cur_y += tbl_h + 0.18

    if data["items"]:
        avail_h = max(1.2, 6.85 - cur_y)
        font_sz = 16.5 if len(data["items"]) <= 5 and cur_y < 3.5 else 14.5
        p_specs = []
        for kind, val in data["items"]:
            if kind == "li":
                prefix, txt = val
                runs = [(prefix, font_sz, TEAL, True, False)] + tokenize_inline(txt, font_sz, WHITE)
                p_specs.append((runs, 7))
            elif kind == "quote":
                runs = [("❝ ", font_sz, TEAL, True, False)] + tokenize_inline(val, font_sz - 0.5, GRAY)
                p_specs.append((runs, 7))
            elif kind == "h3":
                p_specs.append(([(strip_md_plain(val), font_sz + 1, TEAL, True, False)], 6))
            else:
                p_specs.append((tokenize_inline(val, font_sz, WHITE), 6))
        add_paragraphs(slide, Inches(0.75), Inches(cur_y), Inches(11.8), Inches(avail_h), p_specs)

    add_footer(slide, page_num, total_pages)
    return slide


def build():
    md_text = MD_PATH.read_text(encoding="utf-8")
    notes_map = parse_notes(NOTES_PATH)
    raw_slides = split_slides(md_text)

    prs = Presentation()
    prs.slide_width = SLIDE_W
    prs.slide_height = SLIDE_H

    total = len(raw_slides)
    notes_attached = 0
    for idx, block in enumerate(raw_slides, start=1):
        parsed = parse_one_slide(block)
        sl = render_slide(prs, parsed, idx, total)
        sid = parsed["sid"]
        if sid and sid in notes_map:
            sl.notes_slide.notes_text_frame.text = notes_map[sid]
            notes_attached += 1

    prs.save(OUT_PATH)
    print(f"Built {OUT_PATH} ({total} slides, {notes_attached} speaker notes embedded)")


if __name__ == "__main__":
    build()
