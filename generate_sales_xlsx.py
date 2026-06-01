#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Sotuv bo'limi uchun 5000 ta namunaviy (sintetik) yozuvni yaratib,
haqiqiy .xlsx (Excel) fayliga yozadi.
Faqat Python standart kutubxonalaridan foydalanadi (tashqi kutubxona kerak emas).
"""

import random
import datetime
import zipfile

ROWS = 5000
OUTPUT = "sotuv_malumotlari.xlsx"

random.seed(42)

# --- Namunaviy lug'atlar ---
ISMLAR = ["Aziz", "Bekzod", "Dilnoza", "Eldor", "Farrux", "Gulnora", "Hamid",
          "Iroda", "Jasur", "Kamola", "Laziz", "Madina", "Nodir", "Oysha",
          "Pulat", "Rustam", "Sevara", "Temur", "Umida", "Valijon", "Xurshid",
          "Yulduz", "Zarina", "Akmal", "Barno", "Davron", "Feruza", "Gavhar"]
FAMILIYALAR = ["Karimov", "Yusupov", "Rahimova", "Tursunov", "Ergashev",
               "Saidova", "Qodirov", "Mirzayeva", "Olimov", "Nazarova",
               "Sobirov", "Yo'ldosheva", "Ibragimov", "Hasanova", "Toshpo'latov"]

HUDUDLAR = ["Toshkent", "Samarqand", "Buxoro", "Andijon", "Farg'ona",
            "Namangan", "Qashqadaryo", "Surxondaryo", "Xorazm", "Navoiy",
            "Jizzax", "Sirdaryo", "Qoraqalpog'iston"]

MAHSULOTLAR = {
    "Elektronika": ["Smartfon", "Noutbuk", "Planshet", "Quloqchin", "Televizor",
                     "Smart soat", "Klaviatura", "Sichqoncha", "Monitor", "Power bank"],
    "Maishiy texnika": ["Muzlatgich", "Kir yuvish mashinasi", "Changyutgich",
                          "Mikroto'lqinli pech", "Konditsioner", "Dazmol", "Blender"],
    "Kiyim-kechak": ["Ko'ylak", "Shim", "Kurtka", "Poyabzal", "Futbolka",
                      "Sviter", "Palto", "Bosh kiyim"],
    "Oziq-ovqat": ["Choy", "Qahva", "Shokolad", "Pechenye", "Konserva",
                    "Yog'", "Shakar", "Un"],
    "Kanstovarlar": ["Daftar", "Ruchka", "Qalam", "Papka", "Skotch", "Marker"],
}
KATEGORIYALAR = list(MAHSULOTLAR.keys())

TOLOV_TURLARI = ["Naqd", "Plastik karta", "Bank o'tkazmasi", "Onlayn to'lov", "Bo'lib to'lash"]
STATUSLAR = ["Yakunlangan", "Yakunlangan", "Yakunlangan", "Kutilmoqda", "Bekor qilingan"]
SOTUVCHILAR = [f"{random.choice(ISMLAR)} {random.choice(FAMILIYALAR)}" for _ in range(15)]

# --- Sarlavhalar ---
HEADERS = ["Sotuv ID", "Sana", "Mijoz", "Hudud", "Mahsulot", "Kategoriya",
           "Soni", "Birlik narxi (so'm)", "Chegirma %", "Jami summa (so'm)",
           "Sotuvchi", "To'lov turi", "Status"]

# Ustun turlari: s=string, n=number, d=date
COL_TYPES = ["s", "d", "s", "s", "s", "s", "n", "money", "n", "money", "s", "s", "s"]

EPOCH = datetime.date(1899, 12, 30)  # Excel sana boshlanishi


def excel_serial(d):
    return (d - EPOCH).days


def xml_escape(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;")
            .replace(">", "&gt;").replace('"', "&quot;").replace("'", "&apos;"))


def col_letter(idx):
    """0-indexli ustun raqamini harfga aylantiradi (0->A)."""
    result = ""
    idx += 1
    while idx > 0:
        idx, rem = divmod(idx - 1, 26)
        result = chr(65 + rem) + result
    return result


# --- Ma'lumotlarni generatsiya qilish ---
def generate_rows():
    start = datetime.date(2024, 1, 1)
    end = datetime.date(2026, 5, 31)
    span = (end - start).days
    rows = []
    for i in range(1, ROWS + 1):
        sale_id = f"ORD-{i:05d}"
        sana = start + datetime.timedelta(days=random.randint(0, span))
        mijoz = f"{random.choice(ISMLAR)} {random.choice(FAMILIYALAR)}"
        hudud = random.choice(HUDUDLAR)
        kategoriya = random.choice(KATEGORIYALAR)
        mahsulot = random.choice(MAHSULOTLAR[kategoriya])
        soni = random.randint(1, 25)
        birlik_narxi = random.randint(20, 1500) * 1000  # so'mda
        chegirma = random.choice([0, 0, 0, 5, 10, 15, 20])
        jami = round(soni * birlik_narxi * (1 - chegirma / 100))
        sotuvchi = random.choice(SOTUVCHILAR)
        tolov = random.choice(TOLOV_TURLARI)
        status = random.choice(STATUSLAR)
        rows.append([sale_id, excel_serial(sana), mijoz, hudud, mahsulot,
                     kategoriya, soni, birlik_narxi, chegirma, jami,
                     sotuvchi, tolov, status])
    return rows


def build_cell(col_idx, row_idx, value, ctype):
    ref = f"{col_letter(col_idx)}{row_idx}"
    if ctype == "s":
        return f'<c r="{ref}" t="inlineStr"><is><t>{xml_escape(value)}</t></is></c>'
    if ctype == "d":
        return f'<c r="{ref}" s="2"><v>{value}</v></c>'
    if ctype == "money":
        return f'<c r="{ref}" s="3"><v>{value}</v></c>'
    return f'<c r="{ref}"><v>{value}</v></c>'


def build_sheet(rows):
    parts = []
    parts.append('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>')
    parts.append('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">')
    last_col = col_letter(len(HEADERS) - 1)
    parts.append(f'<dimension ref="A1:{last_col}{ROWS + 1}"/>')
    parts.append('<sheetViews><sheetView workbookViewId="0">'
                 '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
                 '</sheetView></sheetViews>')
    parts.append('<sheetFormatPr defaultRowHeight="15"/>')
    # Ustun kengliklari
    widths = [12, 12, 22, 18, 22, 18, 8, 18, 11, 20, 22, 16, 14]
    parts.append('<cols>')
    for idx, w in enumerate(widths):
        parts.append(f'<col min="{idx+1}" max="{idx+1}" width="{w}" customWidth="1"/>')
    parts.append('</cols>')
    parts.append('<sheetData>')
    # Sarlavha qatori
    parts.append('<row r="1">')
    for c, h in enumerate(HEADERS):
        parts.append(f'<c r="{col_letter(c)}1" s="1" t="inlineStr"><is><t>{xml_escape(h)}</t></is></c>')
    parts.append('</row>')
    # Ma'lumot qatorlari
    for r, row in enumerate(rows, start=2):
        parts.append(f'<row r="{r}">')
        for c, val in enumerate(row):
            parts.append(build_cell(c, r, val, COL_TYPES[c]))
        parts.append('</row>')
    parts.append('</sheetData>')
    parts.append('</worksheet>')
    return "".join(parts)


CONTENT_TYPES = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>'''

RELS = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>'''

WORKBOOK = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Sotuvlar" sheetId="1" r:id="rId1"/></sheets>
</workbook>'''

WORKBOOK_RELS = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>'''

STYLES = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2">
<numFmt numFmtId="164" formatCode="yyyy-mm-dd"/>
<numFmt numFmtId="165" formatCode="#,##0"/>
</numFmts>
<fonts count="2">
<font><sz val="11"/><color theme="1"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
</fonts>
<fills count="3">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF4472C4"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>'''


def main():
    rows = generate_rows()
    sheet_xml = build_sheet(rows)
    with zipfile.ZipFile(OUTPUT, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", CONTENT_TYPES)
        z.writestr("_rels/.rels", RELS)
        z.writestr("xl/workbook.xml", WORKBOOK)
        z.writestr("xl/_rels/workbook.xml.rels", WORKBOOK_RELS)
        z.writestr("xl/styles.xml", STYLES)
        z.writestr("xl/worksheets/sheet1.xml", sheet_xml)
    print(f"Tayyor: {OUTPUT} | qatorlar (sarlavhasiz): {len(rows)}")


if __name__ == "__main__":
    main()
