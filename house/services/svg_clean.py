"""Make an uploaded SVG safe to serve from our own domain.

An SVG opened directly in a browser runs its scripts with the site's origin, so an
uploaded icon keeps only drawing elements and drawing attributes: no scripts, no
event handlers, no foreignObject, no links to other documents and no DOCTYPE
(which also rules out entity tricks). Anything we cannot parse is refused.
"""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET

SVG_NS = "http://www.w3.org/2000/svg"
XLINK_NS = "http://www.w3.org/1999/xlink"
MAX_BYTES = 300 * 1024

TAGS = {
    "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan",
    "defs", "lineargradient", "radialgradient", "stop", "clippath", "mask", "use", "symbol", "title", "desc",
    "pattern", "filter", "fegaussianblur", "feoffset", "feblend", "fecolormatrix", "femerge", "femergenode",
    "feflood", "fecomposite", "fedropshadow",
}
ATTRS = {
    "viewbox", "width", "height", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "d", "points",
    "fill", "fill-opacity", "fill-rule", "clip-rule", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin",
    "stroke-opacity", "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit", "opacity", "transform", "id",
    "class", "offset", "stop-color", "stop-opacity", "gradientunits", "gradienttransform", "spreadmethod", "fx",
    "fy", "clip-path", "mask", "font-size", "font-family", "font-weight", "text-anchor", "dominant-baseline",
    "preserveaspectratio", "style", "href", "patternunits", "patterntransform", "stddeviation", "dx", "dy", "in",
    "in2", "result", "mode", "values", "type", "flood-color", "flood-opacity", "operator", "filter",
    "maskunits", "clippathunits", "version", "xmlns",
}
BAD_VALUE = re.compile(r"url\(\s*['\"]?\s*(?!#)|javascript:|expression\(|@import", re.I)


class UnsafeSvg(ValueError):
    pass


def _local(name: str) -> str:
    return name.rsplit("}", 1)[-1].lower()


def _clean(el: ET.Element) -> None:
    for child in list(el):
        if _local(child.tag) not in TAGS:
            el.remove(child)
        else:
            _clean(child)
    for key in list(el.attrib):
        name, value = _local(key), el.attrib[key]
        if name not in ATTRS or BAD_VALUE.search(value) or (name == "href" and not value.startswith("#")):
            del el.attrib[key]


def clean_svg(raw: bytes) -> bytes:
    if len(raw) > MAX_BYTES:
        raise UnsafeSvg("SVG більший за 300 КБ.")
    text = raw.decode("utf-8", errors="strict") if raw else ""
    if re.search(r"<!DOCTYPE|<!ENTITY", text, re.I):
        raise UnsafeSvg("SVG з DOCTYPE не приймаємо.")
    try:
        root = ET.fromstring(text)
    except ET.ParseError as exc:
        raise UnsafeSvg("Файл не схожий на SVG.") from exc
    if _local(root.tag) != "svg":
        raise UnsafeSvg("Файл не схожий на SVG.")
    _clean(root)
    ET.register_namespace("", SVG_NS)
    ET.register_namespace("xlink", XLINK_NS)
    return ET.tostring(root, encoding="utf-8")
