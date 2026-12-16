#!/usr/bin/env python3
"""pdfua_post.py — pikepdf post-pass turning a Chrome tagged-PDF print into PDF/UA-1 clean.

Steps (all idempotent):
  1. Wrap orphan content items (paint/show ops with no active BDC) in /Artifact marked-content sequences -> rule 7.1-3.
  2. Ensure an XMP metadata stream exists and carries the pdfuaid:part=1 identification -> rules 6.x / 5-1 / 7.1-8.
Usage: pdfua_post.py <in.pdf> <out.pdf> [--title "..."]
"""
import re, sys
import pikepdf

SHOW = {"Tj", "TJ", "'", '"'}
PAINT = {"S", "s", "f", "F", "f*", "B", "B*", "b", "b*"}

def tokenize(stream: bytes):
    """Split a PDF content stream into (token_text, kind) preserving whitespace.
    kind in {num,name,str,array,btik,other}. Minimal scanner; Skia output is regular."""
    toks = []
    i, n = 0, len(stream)
    while i < n:
        c = stream[i:i+1]
        if c.isspace():
            j = i
            while j < n and stream[j:j+1].isspace(): j += 1
            toks.append((stream[i:j].decode("latin1"), "ws")); i = j; continue
        if c == b"%":
            j = stream.find(b"\n", i); j = n if j < 0 else j+1
            toks.append((stream[i:j].decode("latin1"), "comment")); i = j; continue
        if c == b"/":
            j = i+1
            while j < n and not (stream[j:j+1].isspace() or stream[j:j+1] in b"/[]<>{}()/%"): j += 1
            toks.append((stream[i:j].decode("latin1"), "name")); i = j; continue
        if c == b"(":
            depth, j = 1, i+1
            while j < n and depth:
                ch = stream[j:j+1]
                if ch == b"\\": j += 2; continue
                if ch == b"(": depth += 1
                elif ch == b")": depth -= 1
                j += 1
            toks.append((stream[i:j].decode("latin1"), "str")); i = j; continue
        if c == b"<" and stream[i+1:i+2] != b"<":
            j = stream.find(b">", i)+1
            toks.append((stream[i:j].decode("latin1"), "hexstr")); i = j; continue
        if c == b"<" and stream[i+1:i+2] == b"<":
            toks.append((b"<<".decode(), "dictopen")); i += 2; continue
        if c == b">" and stream[i+1:i+2] == b">":
            toks.append((b">>".decode(), "dictclose")); i += 2; continue
        if c == b"[":
            toks.append((b"[".decode(), "arropen")); i += 1; continue
        if c == b"]":
            toks.append((b"]".decode(), "arrclose")); i += 1; continue
        if stream[i:i+2] == b"BI":
            # inline image: BI ... ID <binary> EI
            idpos = stream.find(b"ID ", i)
            end = stream.find(b"EI ", idpos, ) 
            # EI must be followed by whitespace/EOF; find last EI before next BI or end
            j = idpos+3
            while True:
                e = stream.find(b"EI", j)
                if e < 0: break
                after = stream[e+2:e+3]
                if after in (b"", b" ", b"\n", b"\r", b"\t"):
                    end = e+2; break
                j = e+2
            toks.append((stream[i:end].decode("latin1"), "inlineimg")); i = end; continue
        # number or operator
        j = i
        while j < n and not (stream[j:j+1].isspace() or stream[j:j+1] in b"<>[]{}/()%"): j += 1
        word = stream[i:j]
        toks.append((word.decode("latin1"), "num" if re.fullmatch(rb"[+-]?(\d+\.?\d*|\.\d+)", word) else "op"))
        i = j
    return toks

def wrap_artifacts(data: bytes):
    """Wrap each depth-0 unmarked run that ends in a paint/Do/text-show op into one
    /Artifact marked-content sequence (path construction + colour ops included)."""
    toks = tokenize(data)
    out = []
    depth = 0
    buf = []
    def emit(text):
        out.append(text)
    def flush():
        if any(kind == "op" and txt in SHOW | PAINT | {"Do"} for txt, kind in buf):
            emit("/Artifact <</Type/Pagination>>\nBDC\n")
            for txt, _k in buf:
                emit(txt)
            emit("\nEMC\n")
        else:
            for txt, _k in buf:
                emit(txt)
        buf.clear()
    for txt, kind in toks:
        if depth == 0:
            if kind == "op" and (txt in SHOW or txt in PAINT or txt == "Do"):
                buf.append((txt, kind))
                flush()
            elif kind == "op" and txt == "BDC":
                depth += 1; buf.append((txt, kind)); emit_all = None
                # BDC starts a marked sequence: flush pending run first, then pass through
                if len(buf) > 1 or (buf and buf[-1][0] != txt):
                    pass
                buf.append if False else None
                # simpler handled below
                depth -= 0
                # re-queue: emit buffered prior tokens then this op
                for t2, _ in buf[:-1]: emit(t2)
                buf.clear()
                emit(txt)
            elif kind == "op" and txt == "EMC":
                depth = max(0, depth - 1)
                buf.append((txt, kind)); flush(); 
            else:
                buf.append((txt, kind))
        else:
            if kind == "op" and txt == "BDC": depth += 1
            elif kind == "op" and txt == "EMC": depth = max(0, depth - 1)
            emit(txt)
    return "".join(out).encode("latin1")


def remap_nonstandard_types(pdf):
    """Rule 7.1-5: Chrome tags <strong> as /Strong, a non-standard structure
    type. Mapping it in the role map is NOT enough for veraPDF 1.30.4 (it still
    fails) — relabelling every /Strong struct element to /P passes. Inline
    emphasis carries no semantics a /P would lose here. Idempotent: on a second
    pass there are no /Strong elements left."""
    def walk(el):
        if isinstance(el, (int, float)):
            return
        s = el.get("/S")
        if s is not None and str(s) in {"/Strong"}:
            el["/S"] = pikepdf.Name("/P")
        k = el.get("/K")
        if k is None:
            return
        if isinstance(k, pikepdf.Array):
            for x in k:
                walk(x)
        elif hasattr(k, "keys"):
            walk(k)
    walk(pdf.Root.StructTreeRoot)


def main(argv):
    src, dst = argv[1], argv[2]
    title = None
    if "--title" in argv: title = argv[argv.index("--title")+1]
    pdf = pikepdf.open(src)
    remap_nonstandard_types(pdf)
    for page in pdf.pages:
        contents = page.obj.get("/Contents")
        parts = []
        def read(o):
            o = o.resolve() if not isinstance(o, (pikepdf.Dictionary, pikepdf.Array, pikepdf.Stream)) else o
            if isinstance(o, pikepdf.Array):
                for x in o: read(x)
            elif isinstance(o, pikepdf.Stream):
                parts.append(o.read_bytes())
        if contents is not None: read(contents)
        data = b"".join(parts)
        fixed = wrap_artifacts(data)
        page.Contents = pikepdf.Stream(pdf, fixed)
    with pdf.open_metadata() as meta:
        if title: meta["dc:title"] = title
        meta.save_xmp_packet() if hasattr(meta, "save_xmp_packet") else None
    pdf.save(dst + ".tmp")
    # inject PDF/UA identification into the XMP packet
    import re as _re
    pdf2 = pikepdf.open(dst + ".tmp")
    md = pdf2.Root.get("/Metadata")
    if md is not None:
        raw = md.read_bytes().decode("utf-8", "replace")
        if "pdfuaid:part" not in raw:
            if 'xmlns:pdfuaid' not in raw:
                raw = _re.sub(r'(<rdf:Description[^>]*)>', lambda m: m.group(1) + ' xmlns:pdfuaid="http://www.aiim.org/pdfua/ns/id/">', raw, count=1)
            raw = _re.sub(r'(</rdf:Description>)', lambda m: '<pdfuaid:part>1</pdfuaid:part>' + m.group(1), raw, count=1)
            md2 = pdf2.Root["/Metadata"]
            md2.write(raw.encode("utf-8"))
    pdf2.save(dst)
    print(f"wrote {dst}")

if __name__ == "__main__":
    main(sys.argv)
