from pathlib import Path
from html import escape
import json
import re
import shutil

PROJECT = Path(__file__).resolve().parent
ROOT = PROJECT / "public"
DIST = PROJECT / "dist"
COMPONENTS = (ROOT / "assets/components").resolve()

INCLUDE = re.compile(
    r"<!--\s*include:([\w/-]+)\s*-->"
    r"|<div\s+data-component=([\"'])([\w/-]+)\2\s*>\s*</div>"
)
METADATA = re.compile(r"<!--\s*(\{.*?\})\s*-->", re.DOTALL)
VARIABLE = re.compile(r"\{\{\s*(\w+)\s*\}\}")
ACTIVE_LINK = re.compile(r"\sdata-(page|section)=([\"'])([^\"']+)\2")
SCRIPT = re.compile(r"(?:[\w.-]+/)*[\w.-]+\.js")


def route(path):
    return re.sub(r"(?:^|/)index\.html$", "", path).strip("/")


def make_renderer():
    cache = {}

    def render(html, stack=()):
        def include(match):
            name = match[1] or match[3]
            filename = name + ("index.html" if name.endswith("/") else ".html")
            path = (COMPONENTS / filename).resolve()

            if not path.is_relative_to(COMPONENTS):
                raise ValueError(f"Invalid component: {name}")
            if path in stack:
                raise ValueError(f"Circular component: {name}")
            if path not in cache:
                if not path.is_file():
                    raise FileNotFoundError(f"Component not found: {name}")
                cache[path] = render(path.read_text(encoding="utf-8"), (*stack, path))

            return cache[path]

        return INCLUDE.sub(include, html)

    return render


def script_tags(scripts, prefix):
    if not isinstance(scripts, list):
        raise ValueError("scripts must be a list of strings")

    tags = []
    for script in scripts:
        if (
            not isinstance(script, str)
            or not SCRIPT.fullmatch(script)
            or any(part in (".", "..") for part in script.split("/"))
        ):
            raise ValueError(f"Invalid script path: {script!r}")
        if not (ROOT / "assets/js" / script).is_file():
            raise FileNotFoundError(f"Script not found: {script}")

        src = escape(f"{prefix}assets/js/{script}", quote=True)
        tags.append(f'<script type="module" src="{src}"></script>')

    return "\n  ".join(tags)


def build_page(page, render):
    relative = page.relative_to(DIST)
    prefix = "../" * len(relative.parent.parts) or "./"
    if relative.as_posix() == "404.html":
        prefix = "/"
    current = route(relative.as_posix())
    html = page.read_text(encoding="utf-8")

    match = METADATA.search(html)
    metadata = json.loads(match[1]) if match else {}
    if not isinstance(metadata, dict):
        raise ValueError(f"Invalid metadata: {relative}")
    if match:
        html = html[:match.start()] + html[match.end():]

    variables = {
        "root": prefix,
        "title": escape(metadata.get("title", "Less, but better")),
        "description": escape(metadata.get("description", "Simple tools. Less noise. More life.")),
        "scripts": script_tags(metadata.get("scripts", []), prefix),
    }

    def substitute(match):
        name = match[1]
        if name not in variables:
            raise ValueError(f"Unknown variable: {name} in {relative}")
        return variables[name]

    def mark_active(match):
        kind, target = match[1], route(match[3])
        if current == target:
            return ' aria-current="page"'
        if kind == "section" and target and current.startswith(target + "/"):
            return ' aria-current="location"'
        return ""

    html = VARIABLE.sub(substitute, render(html))
    html = ACTIVE_LINK.sub(mark_active, html)
    page.write_text(html, encoding="utf-8")
    print(f"Built: {relative.as_posix()}")


def ignore(directory, names):
    excluded = {".git", "__pycache__", ".DS_Store", "Thumbs.db"}
    if Path(directory) == ROOT / "assets":
        excluded.add("components")
    return excluded.intersection(names)


def build():
    if not (ROOT / "index.html").is_file():
        raise FileNotFoundError(f"Missing index.html: {ROOT}")
    if not COMPONENTS.is_dir():
        raise FileNotFoundError(f"Missing components: {COMPONENTS}")

    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(ROOT, DIST, ignore=ignore)

    render = make_renderer()
    for page in sorted(DIST.rglob("*.html")):
        if page.relative_to(DIST).parts[0] != "assets":
            build_page(page, render)

    (DIST / ".nojekyll").touch()
    print("Build complete: dist/")


if __name__ == "__main__":
    build()