import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

from PIL import Image
import numpy as np

DPI = 150


def load(p):
    return np.array(Image.open(p).convert("L"))


def px(v):
    return int(v * DPI / 72)


def ink_top(a, x0, x1, y0, y1, thr=200, minpx=2):
    sub = a[px(y0):px(y1), px(x0):px(x1)]
    rows = np.where((sub < thr).sum(axis=1) >= minpx)[0]
    return None if not len(rows) else round(y0 + rows[0] * 72 / DPI, 2)


def bar_top(a, x0, x1, y0, y1):
    sub = a[px(y0):px(y1), px(x0):px(x1)]
    frac = (sub < 128).mean(axis=1)
    rows = np.where(frac > 0.45)[0]
    if not len(rows):
        return None
    top = rows[0]
    return round(y0 + top * 72 / DPI, 2)


def rule_y(a, x0, x1, y0, y1):
    sub = a[px(y0):px(y1), px(x0):px(x1)]
    rows = np.where(((sub < 200) & (sub > 90)).sum(axis=1) > (x1 - x0) * DPI / 72 * 0.8)[0]
    return None if not len(rows) else round(y0 + rows[0] * 72 / DPI, 2)


# Region geometry from the 2026-12-16 render report (pt). Anchor definitions,
# methods, label texts and expected positions come from the committed contract;
# these regions are the measurement windows the extractor rasterizes in.
WORD_REGIONS = {
    "A_hdr_title": (28, 200, 20, 44),
    "B_point_id_row": (28, 120, 46, 62),
    "C_primary_label": (28, 108, 104, 122),
    "D_name_row": (28, 100, 122, 138),
    "E_mobile_row": (28, 105, 156, 176),
    "H_ln_label": (28, 100, 227, 246),
    "I_ln_body_l1": (103, 470, 229, 245),
    "J_directions_label": (28, 100, 271, 292),
    "K_mp_description_label": (28, 100, 314, 336),
    "G_pv_field_top": (28, 100, 182, 204),
}
BAND_REGIONS = {
    "L_last_measurements_band": (28, 584, 330, 362),
    "M_installed_equipment_band": (28, 584, 418, 442),
    "N_new_measurement_band": (28, 584, 484, 508),
}
RULE_REGIONS = {
    "F_contacts_rule": (28, 470, 168, 186),
}
VERIFY_SLACK_PT = 15.0


def bbox_lines(pdf):
    out = subprocess.run(
        ["pdftotext", "-bbox-layout", pdf, "-"], capture_output=True, text=True, check=True
    ).stdout
    root = ET.fromstring(out)
    lines = []
    def local(tag):
        return tag.split("}")[-1]
    for line in [el for el in root.iter() if local(el.tag) == "line"]:
        text = "".join(
            (word.text or "") for word in line if local(word.tag) == "word"
        )
        norm = re.sub(r"\s+", "", text).lower()
        lines.append(
            (norm, float(line.get("xMin")), float(line.get("yMin")), float(line.get("xMax")), float(line.get("yMax")))
        )
    return lines


def find_label(lines, name, candidates, expected_pt):
    best = None
    for norm, x0, y0, x1, y1 in lines:
        for cand in candidates:
            cnorm = re.sub(r"\s+", "", cand).lower()
            if norm.startswith(cnorm) and abs(y0 - expected_pt) <= VERIFY_SLACK_PT:
                dist = abs(y0 - expected_pt)
                if best is None or dist < best[0]:
                    best = (dist, (x0, y0, x1, y1))
    return best


def main():
    if len(sys.argv) not in (3, 4):
        print("usage: fcn-parity-anchors.py <page-150dpi.png> <page1.pdf> [contract.json]", file=sys.stderr)
        sys.exit(2)
    png = sys.argv[1]
    pdf = sys.argv[2]
    contract_path = sys.argv[3] if len(sys.argv) == 4 else None
    if contract_path is None:
        import os
        contract_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fcn-fixtures", "parity-p1-contract.json")
    with open(contract_path) as fh:
        contract = json.load(fh)
    a = load(png)
    lines = bbox_lines(pdf)
    out = {}
    errors = {}
    for name, anchor in contract["anchors"].items():
        method = anchor["method"]
        expected_pt = anchor["pt"]
        if method in ("word", "band"):
            hit = find_label(lines, name, anchor["text"].split("|"), expected_pt)
            if hit is None:
                errors[name] = (
                    "label text %r not found within %.1f pt of expected %.2f"
                    % (anchor["text"], VERIFY_SLACK_PT, expected_pt)
                )
                out[name] = None
                continue
        if method == "word":
            out[name] = ink_top(a, *WORD_REGIONS[name])
            if out[name] is None:
                errors[name] = "no ink in region %s" % (WORD_REGIONS[name],)
        elif method == "band":
            out[name] = bar_top(a, *BAND_REGIONS[name])
            if out[name] is None:
                errors[name] = "no band bar in region %s" % (BAND_REGIONS[name],)
        elif method == "rule":
            x0, x1 = RULE_REGIONS[name][:2]
            y0 = anchor.get("yMin", RULE_REGIONS[name][2])
            y1 = anchor.get("yMax", RULE_REGIONS[name][3])
            out[name] = rule_y(a, x0, x1, y0, y1)
            if out[name] is None:
                errors[name] = "no rule in region %s" % ((x0, x1, y0, y1),)
        elif method == "region_ink":
            out[name] = ink_top(a, anchor["xMin"], anchor["xMax"], anchor["yMin"], anchor["yMax"])
            if out[name] is None:
                errors[name] = "no ink in contract region"
    out["__errors"] = errors
    print(json.dumps(out))


if __name__ == "__main__":
    main()
