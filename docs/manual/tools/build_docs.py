# Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
"""Writes the manual from the project's content modules (tools/project.py names them): ../README.md,
../latex/General/Meta.tex, ../latex/Chapters/Body.tex and About.tex, and ../steps.json (the steps as
data, read by the tutorial video).

Block types: h, p, img, imgs, table, step, parts, screws, note, good, warn, and option: a yellow square
for something the normal build does without, ("option", anchor, name, state, [blocks]). Its steps are
called <section>-opt <number>, are not counted with the normal ones and are not in steps.json. "wide" instead of a step's picture height
puts the picture over the whole width, for drawings with small letters.
Inline markup in text: **bold**, `code`, [text](link). [text](#anchor) goes to an option or a section.
"""
import importlib, json, os, re, sys
import project as PJ

HERE = os.path.dirname(os.path.abspath(__file__))
MODS = [importlib.import_module(m) for m in PJ.CONTENT_MODULES]
CAT = {k: v for m in MODS for k, v in getattr(m, "CATALOG", {}).items()}
BLOCKS = [b for m in MODS for b in m.BLOCKS]
SCREW_COLOR = {6: "pink", 8: "blue", 10: "purple", 12: "green", 16: "yellow", 20: "red"}
SCREWS = sorted({pic for _, pic in CAT.values() if isinstance(pic, int)})
SMALL = [(k, n) for k, n in (("washer", "washer"), ("insert", "insert"), ("pin", "filament pin")) if any(p == k for _, p in CAT.values())]


def tex(s):
    """Inline markup to LaTeX."""
    out, pos = [], 0
    for m in re.finditer(r"\*\*(.+?)\*\*|`(.+?)`|\[(.+?)\]\((.+?)\)", s):
        out.append(esc(s[pos:m.start()]))
        if m.group(1):
            out.append(r"\textbf{%s}" % tex(m.group(1)))
        elif m.group(2):
            out.append(r"\code{%s}" % esc(m.group(2)).replace(r"\_", r"\_\allowbreak "))
        else:
            url = m.group(4)
            if url.startswith("../"):
                url = PJ.REPO + "/blob/%s/" % getattr(PJ, "BRANCH", "master") + os.path.normpath(os.path.join("docs/manual", url))
            if url.startswith("#"):
                out.append(r"\hyperlink{%s}{%s}" % (url[1:], tex(m.group(3))))
            else:
                out.append(r"\href{%s}{%s}" % (url.replace("_", r"\_").replace("%", r"\%"), tex(m.group(3))))
        pos = m.end()
    out.append(esc(s[pos:]))
    return "".join(out)


def esc(s):
    for a, b in (("\\", r"\textbackslash "), ("&", r"\&"), ("%", r"\%"), ("#", r"\#"), ("_", r"\_"), (" x ", r"\,×\,")):
        s = s.replace(a, b)
    return s


def need_tex(qty, key):
    label, pic = CAT[key]
    if isinstance(pic, int):
        icon = r"\screwpic{%d}{Scr%d}" % (pic, pic)
    elif pic in ("washer", "insert", "pin"):
        icon = r"\%spic" % pic
    else:
        icon = r"\thumb{%s}" % pic
    return r"\need{%d}{%s}{%s}" % (qty, icon, esc(label))


def need_md(qty, key):
    label, pic = CAT[key]
    return "%d x %s%s" % (qty, label, " (%s)" % SCREW_COLOR[pic] if isinstance(pic, int) else "")


def table_tex(head, rows):
    short = max(len(r[0]) for r in rows) <= 32 and len(head) < 4
    spec = "@{}" + ("l" if short else "Y") + "Y" * (len(head) - 1) + "@{}"
    lines = [r"{\small\zebra\begin{tabularx}{\linewidth}{%s}" % spec, r"\toprule",
             " & ".join(r"\thd{%s}" % tex(h) for h in head) + r" \\ \midrule"]
    lines += [" & ".join(tex(c) for c in r) + r" \\" for r in rows]
    return "\n".join(lines + [r"\bottomrule", r"\end{tabularx}}", ""])


def table_md(head, rows):
    out = ["| " + " | ".join(head) + " |", "|" + " --- |" * len(head)]
    return "\n".join(out + ["| " + " | ".join(r) + " |" for r in rows]) + "\n"


def slug(title):
    """The anchor GitHub gives a heading."""
    return re.sub(r"[^\w\- ]", "", title.lower()).replace(" ", "-")


def emit(b):
    """One block -> (latex, markdown)."""
    k = b[0]
    if k == "h":
        goal = "\\hypertarget{%s}{}" % slug(b[1]) if slug(b[1]) in LINKED else ""
        return "\\section{%s}%s\n" % (esc(b[1]), goal), "## %s\n" % b[1]
    if k == "option":
        _, anchor, name, state, inner = b
        ts, ms = zip(*[emit(x) for x in inner])
        t = "\\begin{optionbox}{%s}{%s}{%s}\n%s\\end{optionbox}\n" % (anchor, esc(name), tex(state), "\n".join(ts))
        md = '<a id="%s"></a>\n\n<table><tr><td>\n\n<img src="img/optional.svg" alt="OPTIONAL" height="26">\n\n' % anchor + \
             "### Optional: %s\n\n*%s*\n\n" % (name, state) + "\n".join(re.sub(r"^### ", "#### ", m) for m in ms) + "\n</td></tr></table>\n"
        return t, md
    if k == "p":
        return tex(b[1]) + "\n", b[1] + "\n"
    if k == "page":                       # the PDF starts a new page here; the Markdown has no pages
        return "\\clearpage\n", ""
    if k == "img":
        return "\\begin{center}\\includegraphics[width=%.2f\\linewidth]{%s}\\end{center}\n" % (b[2], b[1]), \
               '<p align="center"><img src="img/%s.png" width="%d%%"></p>\n' % (b[1], int(b[2] * 100))
    if k == "imgs":
        n = b[2]
        w = 0.96 / n
        cells = ["\\begin{minipage}[b]{%.3f\\linewidth}\\centering\\includegraphics[width=\\linewidth,height=5.2cm,keepaspectratio]{%s}"
                 "\\par\\vspace{2pt}{\\small\\bfseries %s}\\end{minipage}" % (w, f, esc(c)) for f, c in b[1]]
        md = "| " + " | ".join('<img src="img/%s.png" width="%d">' % (f, 780 // n) for f, _ in b[1]) + " |\n|" + \
             " :---: |" * len(b[1]) + "\n| " + " | ".join("**%s**" % c for _, c in b[1]) + " |\n"
        return "\\begin{center}\n" + "\\hfill".join(cells) + "\n\\end{center}\n", md
    if k == "table":
        return table_tex(b[1], b[2]), table_md(b[1], b[2])
    if k == "step":
        _, sid, title, tag, parts, img, text, h = b
        needs = "\n".join(need_tex(q, key) for q, key in parts)
        wide = h == "wide"                # a drawing over the whole width, under the text
        t = "\\%s{%s}{%s}{%s}{%s}{%s}{%s}%s\n" % ("widestep" if wide else "buildstep", sid, esc(title), tex(tag).replace("x ", "×\\,", 1) if tag.startswith("x ") else tex(tag), needs, img, tex(text),
                                                           "" if wide else "{%.1fcm}" % h)
        md = "### %s  %s%s\n\n" % (sid, title, "  (%s)" % tag if tag else "")
        if parts:
            md += "**You need:** " + ", ".join(need_md(q, key) for q, key in parts) + "\n\n"
        md += '<p align="center"><img src="img/%s.png" width="640"></p>\n\n%s\n' % (img, text)
        return t, md
    if k == "parts":
        cells = ["\\partcell{%d}{%s}{%s}" % (q, CAT[key][1], esc(CAT[key][0])) for q, key in b[1]]
        rows = ["".join(cells[i:i + 4]) for i in range(0, len(cells), 4)]
        t = "\\begin{center}\n" + "\\par\\vspace{4pt}\n".join(rows) + "\n\\end{center}\n"
        md = ""
        for i in range(0, len(b[1]), 4):
            row = b[1][i:i + 4]
            md += "| " + " | ".join('<img src="img/%s.png" width="150">' % CAT[key][1] for _, key in row) + " |\n"
            md += "|" + " :---: |" * len(row) + "\n| " + " | ".join("**%d x** %s" % (q, CAT[key][0]) for q, key in row) + " |\n\n"
        return t, md
    if k == "screws":
        cells = [r"\screwpic{%d}{Scr%d} & M3\,×\,%d" % (n, n, n) for n in SCREWS]
        if SMALL:
            cells.append("\\quad".join(r"\%spic" % k for k, _ in SMALL) + " & " + ", ".join(n for _, n in SMALL))
        if len(cells) % 2:
            cells.append("&")
        half = len(cells) // 2
        rows = "\n".join("    %s & %s \\\\[3pt]" % (cells[i], cells[i + half]) for i in range(half))
        t = "\\begin{nota}\\textbf{Screws are colour-coded by length in the pictures.} Real screws are all the same colour. They\n" \
            "are drawn here at real size: hold a screw against the page.\n\n" \
            "\\vspace{4pt}\\begin{tabular}{@{}l@{\\enskip}l@{\\hspace{2.2em}}l@{\\enskip}l@{}}\n" + rows + "\n\\end{tabular}\\end{nota}\n"
        md = "Screws are colour-coded by length in the pictures (real ones are all the same colour):\n\n" + \
             table_md(["Screw", "Colour in the pictures"], [["M3 x %d" % n, SCREW_COLOR[n]] for n in SCREWS]) + \
             ("\nYellow cylinders are heat-set inserts, light grey discs are washers.\n" if SMALL else "")
        return t, md
    env = {"note": "nota", "good": "goodbox", "warn": "aviso"}[k]
    mark = {"note": "> ", "good": "> ", "warn": "> **Warning.** "}[k]
    return "\\begin{%s}%s\\end{%s}\n" % (env, tex(b[1]), env), mark + b[1] + "\n"


OPTIONS = [b for b in BLOCKS if b[0] == "option"]
LINKED = set(re.findall(r"\]\(#([^)]+)\)", json.dumps(BLOCKS)))
TAG = """<svg xmlns="http://www.w3.org/2000/svg" width="156" height="32" viewBox="0 0 156 32" role="img" aria-label="Optional">
<rect x="1.5" y="1.5" width="153" height="29" fill="#FDC507" stroke="#1E2830" stroke-width="3" stroke-dasharray="7 4"/>
<text x="78" y="22" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="17" font-weight="700" letter-spacing="2" fill="#1E2830">OPTIONAL</text>
</svg>
"""


def check_options():
    """An option that can be mixed up with the normal build, or a link to nowhere, stops the build."""
    normal = [b[1] for b in BLOCKS if b[0] == "step"]
    ids = [x[1] for b in OPTIONS for x in b[4] if x[0] == "step"]
    goals = [b[1] for b in OPTIONS] + [slug(b[1]) for b in BLOCKS if b[0] == "h"]
    wrong = ["option step without '-opt ' in its name: " + i for i in ids if "-opt " not in i]
    wrong += ["used twice: " + i for i in {i for i in ids + goals + normal if (ids + goals + normal).count(i) > 1}]
    wrong += ["a link goes to #%s, which does not exist" % x for x in sorted(LINKED - set(goals))]
    if wrong:
        sys.exit("manual: " + "; ".join(wrong))


def main():
    if OPTIONS or LINKED:
        check_options()
    if OPTIONS:
        with open(os.path.join(HERE, "..", "img", "optional.svg"), "w") as f:
            f.write(TAG)
    L = lambda *p: os.path.join(HERE, "..", "latex", *p)
    os.makedirs(L("Chapters"), exist_ok=True)
    gen = "% Generated by tools/build_docs.py from tools/project.py and the content modules. Do not edit.\n"
    texs, mds = zip(*[emit(b) for b in BLOCKS])
    with open(L("Chapters", "Body.tex"), "w") as f:
        f.write(gen + "\n".join(texs))
    short = PJ.REPO.replace("https://", "")
    facts = [(lab, r"\url{%s}" % url) for lab, url, _ in PJ.LINKS] + [(a, esc(b)) for a, b in PJ.FACTS]
    with open(L("General", "Meta.tex"), "w") as f:
        f.write(gen)
        for k, v in (("guidetitle", PJ.NAME), ("guideshort", "Assembly manual"), ("guidesubtitle", PJ.SUBTITLE),
                     ("guideauthor", PJ.AUTHOR), ("guidehandle", PJ.HANDLE), ("guideversion", PJ.VERSION),
                     ("placeanddate", PJ.PLACE_DATE), ("repourl", PJ.REPO), ("repoShort", short),
                     ("guidekeywords", PJ.KEYWORDS)):
            f.write("\\newcommand\\%s{%s}\n" % (k, v if k in ("repourl",) else esc(v)))
        f.write("\\newcommand\\coverfacts{%\n" + "".join("  %s & %s \\\\\n" % (esc(a), b) for a, b in facts) + "}\n")
    mods = " and ".join(r"\code{tools/%s.py}" % esc(m) for m in PJ.CONTENT_MODULES)
    with open(L("Chapters", "About.tex"), "w") as f:
        f.write(gen + "\\section{About this manual}\n\\sloppy\\raggedright\nThe pictures are drawn from \\code{%s} by the scripts in\n"
                "\\code{docs/manual/tools/}; the text lives in %s. To rebuild\nthe pictures, this PDF and the Markdown "
                "version after a CAD change, run \\code{./build.sh} in \\code{docs/manual/}.\n\n"
                "\\begin{tabularx}{\\linewidth}{@{}lY@{}}\n  \\toprule\n  \\thd{Where} & \\thd{What} \\\\ \\midrule\n"
                % (esc(PJ.STEP).replace(r"\_", r"\_\allowbreak "), mods))
        for _, url, what in PJ.LINKS:
            f.write("  \\url{%s} & %s \\\\\n" % (url, esc(what)))
        f.write("  \\bottomrule\n\\end{tabularx}\n\n\\vspace{1em}\nDesigned and written by \\textbf{\\guideauthor} "
                "(\\href{https://github.com/%s}{\\guidehandle}).\n" % PJ.HANDLE.lstrip("@"))
    steps = [dict(id=b[1], title=b[2], tag=b[3], need=["%d x %s" % (q, CAT[k][0]) for q, k in b[4]], img=b[5], text=b[6])
             for b in BLOCKS if b[0] == "step"]
    with open(os.path.join(HERE, "..", "steps.json"), "w") as f:      # read by ../../video (the tutorial video)
        json.dump(steps, f, indent=1)
        f.write("\n")
    head = "# %s: assembly manual\n\n**%s** · [%s](https://github.com/%s) · Project Olivaw\n\n" % (PJ.NAME, PJ.AUTHOR, PJ.HANDLE, PJ.HANDLE.lstrip("@"))
    head += " · ".join("[%s](%s)" % (lab, url) for lab, url, _ in PJ.LINKS) + "\n\n"
    head += "PDF version: [%s](%s)\n\n" % (PJ.PDF, PJ.PDF)
    head += '<p align="center"><img src="img/hero.png" width="640"></p>\n\n' + PJ.SUMMARY + "\n\n"
    foot = "\n## About this manual\n\nThe pictures are drawn from `%s` by the scripts in [`tools/`](tools/); the text lives in %s. " \
           "To rebuild everything after a CAD change, run `./build.sh` in this folder.\n" \
           % (PJ.STEP, " and ".join("`tools/%s.py`" % m for m in PJ.CONTENT_MODULES))
    with open(os.path.join(HERE, "..", "README.md"), "w") as f:
        f.write(head + "\n".join(mds) + foot)


if __name__ == "__main__":
    main()
