"""从官方完整精灵重新生成杂交小鸟透明部件（240×240 统一坐标）。

流程：读取 assets/bird_parts/parts.js 中的 bbox，以“墨线闭合区域填充 + 颜色筛选”
从 full.png 提取 eyes/brows/beak/tail 的干净透明图层，并用原始移除区域
inpaint 出无五官残影的 body.png。坐标与 bbox 不变，_buildHybridAICanvas 无需改动。

依赖：Python 3.10+、numpy、Pillow、opencv-python。
运行：python tools/regen_bird_parts.py（在仓库根目录或任意目录均可）。
"""
from pathlib import Path
import json

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "assets" / "bird_parts"
MANIFEST = json.loads(
    (ROOT / "parts.js").read_text(encoding="utf-8").split("=", 1)[1].strip().rstrip(";")
)

# 这两个物种的 tail bbox 覆盖整张脸，需扣除五官后只保留毛发/耳朵。
TAIL_SUBTRACT_FACE = {"BirdQuiGon", "BirdYoda"}


def read_rgba(path):
    return np.array(Image.open(str(path)).convert("RGBA"))


def write_rgba(path, rgba):
    Image.fromarray(rgba.astype(np.uint8), mode="RGBA").save(str(path), optimize=True)


def compose_part(rgba, mask):
    """透明区域清零 RGB，避免 PNG 压缩无关像素导致体积膨胀。"""
    rgb = rgba[:, :, :3].copy()
    rgb[mask == 0] = 0
    return np.dstack([rgb, mask])


def body_rgb(hex_color):
    h = hex_color.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def outline_mask(rgba, bbox, dark_threshold=115):
    """提取 bbox 内由深色墨线闭合的区域，保留同色羽毛/眼白内部。"""
    x, y, w, h = [int(v) for v in bbox]
    rgb, alpha = rgba[:, :, :3], rgba[:, :, 3]
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    dark = (hsv[:, :, 2] < dark_threshold).astype(np.uint8) * 255
    dark = cv2.morphologyEx(dark, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8), iterations=1)
    contours, _ = cv2.findContours(dark, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    fill = np.zeros_like(dark)
    for contour in contours:
        if cv2.contourArea(contour) >= 12:
            cv2.drawContours(fill, [contour], -1, 255, -1)
    mask = cv2.bitwise_or(dark, fill)
    zone = np.zeros_like(mask)
    zone[y:y + h, x:x + w] = 255
    return mask & zone & ((alpha > 10).astype(np.uint8) * 255)


def feature_filter(rgba, raw_mask, part, hex_color):
    """眼睛/眉毛/喙只保留特征色，避免把身体底色贴到子代脸上。"""
    hsv = cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2HSV)
    v, s = hsv[:, :, 2], hsv[:, :, 1]
    dist = np.linalg.norm(rgba[:, :, :3].astype(np.float32) - body_rgb(hex_color), axis=2)
    if part == "eyes":
        keep = (v < 115) | ((s < 75) & (v > 165)) | (dist > 65)
    elif part == "brows":
        keep = (v < 115) | (dist > 55)
    elif part == "beak":
        keep = (v < 115) | ((s > 55) & (v > 90))
    else:
        keep = np.ones_like(v, dtype=bool)
    return raw_mask & keep.astype(np.uint8) * 255


def clean_mask(mask, alpha):
    mask = (mask > 0).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8), iterations=1)
    mask = cv2.GaussianBlur(mask, (3, 3), 0.55)
    return np.minimum(alpha, mask).astype(np.uint8)


def build_body(rgba, raw_masks):
    """用原始移除区域（而非颜色筛选后的区域）inpaint，确保身体无五官残影。"""
    union = np.zeros((240, 240), np.uint8)
    for mask in raw_masks:
        if mask is not None:
            union = cv2.bitwise_or(union, (mask > 0).astype(np.uint8) * 255)
    ink = cv2.morphologyEx(union, cv2.MORPH_DILATE, np.ones((5, 5), np.uint8), iterations=1)
    bgr = cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2BGR)
    result = cv2.inpaint(bgr, ink, 5, cv2.INPAINT_TELEA)
    result = cv2.inpaint(result, ink, 3, cv2.INPAINT_TELEA)
    return np.dstack([cv2.cvtColor(result, cv2.COLOR_BGR2RGB), rgba[:, :, 3]])


def regenerate(key, info):
    directory = ROOT / key
    rgba = read_rgba(directory / info["fullPng"])
    alpha = rgba[:, :, 3]
    part_masks, raw_masks = [], []

    for part in ("eyes", "brows", "beak"):
        entry = info.get(part)
        if not isinstance(entry, dict):
            part_masks.append(None)
            raw_masks.append(None)
            continue
        raw = outline_mask(rgba, entry["bbox"])
        part_mask = clean_mask(feature_filter(rgba, raw, part, info["color"]), alpha)
        part_masks.append(part_mask)
        raw_masks.append(raw)
        write_rgba(directory / entry["png"], compose_part(rgba, part_mask))

    tail = info.get("tail")
    if isinstance(tail, dict):
        raw = outline_mask(rgba, tail["bbox"])
        tail_raw = raw.copy()
        if key in TAIL_SUBTRACT_FACE:
            face = np.zeros((240, 240), np.uint8)
            for mask in part_masks:
                if mask is not None:
                    face = cv2.bitwise_or(face, mask)
            face = cv2.dilate(face, np.ones((7, 7), np.uint8), iterations=1)
            tail_raw = cv2.subtract(raw, face)
        tail_mask = clean_mask(tail_raw, alpha)
        part_masks.append(tail_mask)
        raw_masks.append(raw)
        write_rgba(directory / tail["png"], compose_part(rgba, tail_mask))
    else:
        part_masks.append(None)
        raw_masks.append(None)

    write_rgba(directory / info["bodyPng"], build_body(rgba, raw_masks))


def main():
    for key, info in MANIFEST.items():
        regenerate(key, info)
        print("已生成部件:", key)


if __name__ == "__main__":
    main()
