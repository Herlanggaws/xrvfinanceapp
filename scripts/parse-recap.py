"""Parse REKAP from Detail sheet → JSON stdout."""
import json
import re
from openpyxl import load_workbook

wb = load_workbook("docs/sources/0. INVOICE - PT ELANG SENANG SEJAHTERA.xlsx", read_only=True, data_only=True)
ws = wb["Detail"]
rows = []
for row in ws.iter_rows(min_row=7, values_only=True):
    if not row[0]:
        continue
    try:
        int(row[0])
    except (TypeError, ValueError):
        continue
    sales = str(row[5] or "")
    m = re.search(r"INV/[\dA-Z/]+", sales)
    if not m:
        continue
    rows.append(
        {
            "inv": m.group(0).upper(),
            "amount": float(row[11] or 0),
            "paid": float(row[12] or 0),
            "remaining": float(row[13] or 0),
            "status": str(row[15] or "").strip(),
            "customer": str(row[8] or "")[:40],
        }
    )
print(json.dumps(rows))
