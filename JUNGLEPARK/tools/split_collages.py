"""Jungle Park: cut the card collages in assets/Objects into one picture per card (used once, in v3.2).
Each card: white inside, coloured border, picture on top, the name printed at the bottom.
We keep only the picture (trimmed to the ink, padded, longest side 320 px, JPEG) and write it to
assets/Objects/<topic>/<name>.jpg (spaces become underscores). Then run update_objects.bat.

Needs Python with numpy, scipy and Pillow. Run from the JUNGLEPARK folder:
    python tools/split_collages.py assets/Objects [preview.jpg]
COLLAGES below lists each collage file, its topic and the card names in reading order
(None = leave that card out). A collage whose card count doesn't match is skipped with a message.
New pictures don't need a collage: just put single pictures into assets/Objects/<topic>/."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = sys.argv[1]           # assets/Objects
PREVIEW = sys.argv[2] if len(sys.argv) > 2 else None
OUT = sys.argv[3] if len(sys.argv) > 3 else SRC
SIZE = 320

COLLAGES = [
    ('Gemini_Generated_Image_6n5ngj6n5ngj6n5n.jpg', 'weather', [
        'sunny', 'rainy', 'snowy', 'cloudy', 'windy', 'storm', 'rainbow', 'thunder',
        'spring', 'summer', 'autumn', 'winter', 'foggy', 'hail', 'blizzard', 'heatwave']),
    ('Gemini_Generated_Image_b7wjdb7wjdb7wjdb.jpg', 'jobs', [
        'doctor', 'teacher', 'police officer', 'firefighter', 'nurse', 'astronaut', 'pilot', 'engineer',
        'chef', 'artist', 'musician', 'farmer', 'dentist', 'veterinarian', 'scientist', 'mechanic']),
    ('Gemini_Generated_Image_bq0y5kbq0y5kbq0y.jpg', 'home', [
        'chair', 'table', 'bed', 'sofa', 'lamp', 'clock', 'mirror', 'vase',
        'tv', 'radio', 'phone', 'computer', 'toaster', 'kettle', 'mug', 'plate']),
    ('Gemini_Generated_Image_hdjyrdhdjyrdhdjy.jpg', 'nature', [
        'mountains', 'trees', 'river', 'forest', 'lake', 'ocean', 'beach', 'island',
        'valley', 'cave', 'desert', 'hills', 'volcano', 'waterfall', 'glacier', 'tundra']),
    ('Gemini_Generated_Image_mmcwpammcwpammcw.jpg', 'vegetables', [
        'carrot', 'broccoli', 'tomato', 'potato', 'onion', 'garlic', 'cucumber', 'bell pepper',
        'spinach', 'lettuce', 'corn', 'peas', 'mushroom', 'eggplant', 'sweet potato', 'zucchini']),
    ('Gemini_Generated_Image_pkdv5opkdv5opkdv.jpg', 'places', [
        'eiffel tower', 'pyramids', 'great wall', 'taj mahal', 'colosseum', 'statue of liberty', 'big ben', 'sydney opera house',
        'christ the redeemer', 'machu picchu', 'mount fuji', 'acropolis', 'stonehenge', 'burj khalifa', 'golden gate bridge', 'angkor wat']),
    # the bottom row of the planets is wrong ("MAITER", a Saturn with no rings, Earth called Neptune, "SRFTUNE"): left out
    ('Gemini_Generated_Image_se5cn2se5cn2se5c.jpg', 'planets', [
        'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', None, None, None, None]),
    ('Gemini_Generated_Image_xky9dtxky9dtxky9.jpg', 'vehicles', [
        'car', 'bus', 'train', 'airplane', 'helicopter', 'bicycle', 'motorcycle', 'scooter',
        'fire truck', 'police car', 'ambulance', 'truck', 'tractor', 'excavator', 'boat', 'rocket']),
]


def cards(a):
    """Bounding boxes (x0, y0, x1, y1) of the white card insides, in reading order."""
    mn = a.min(axis=2).astype(int)
    mx = a.max(axis=2).astype(int)
    white = (mn >= 246) & (mx - mn <= 6)
    lab, n = ndimage.label(white)
    boxes = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        h = sl[0].stop - sl[0].start
        w = sl[1].stop - sl[1].start
        if w > 400 and h > 200:
            boxes.append((sl[1].start, sl[0].start, sl[1].stop, sl[0].stop))
    # reading order: rows by top edge (cards in a row start at nearly the same y), then x
    boxes.sort(key=lambda b: (round(b[1] / 120), b[0]))
    return boxes


def picture(a, box):
    x0, y0, x1, y1 = box
    m = 14  # stay clear of the rounded border
    card = a[y0 + m:y1 - m, x0 + m:x1 - m]
    ink = card.min(axis=2) < 225          # anything that isn't white paper
    dark = card.max(axis=2) < 90          # the black letters of the name
    rows_ink = ink.any(axis=1)
    rows_dark = dark.sum(axis=1) > 3
    H = card.shape[0]
    # the name: the lowest band of dark rows
    y = H - 1
    while y > 0 and not rows_dark[y]: y -= 1
    while y > 0 and rows_ink[y]: y -= 1      # up through the letters
    text_top = y
    # the picture ends at the next inked row above the gap
    while y > 0 and not rows_ink[y]: y -= 1
    pic_bottom = y + 1
    region = ink[:pic_bottom]
    ys, xs = np.nonzero(region)
    if len(xs) == 0:
        return None
    px0, px1 = xs.min(), xs.max() + 1
    py0, py1 = ys.min(), ys.max() + 1
    crop = card[py0:py1, px0:px1]
    img = Image.fromarray(crop)
    w, h = img.size
    pad = int(max(w, h) * 0.04)
    W, Hh = w + pad * 2, h + pad * 2
    pic = Image.new('RGB', (W, Hh), (255, 255, 255))
    pic.paste(img, (pad, pad))
    k = SIZE / max(W, Hh)
    return pic.resize((max(1, round(W * k)), max(1, round(Hh * k))), Image.LANCZOS), (text_top, pic_bottom, H)


def main():
    report = []
    sheet_items = []
    for fname, cat, names in COLLAGES:
        a = np.asarray(Image.open(os.path.join(SRC, fname)).convert('RGB'))
        bx = cards(a)
        if len(bx) != len(names):
            print('!!', fname, 'found', len(bx), 'cards, expected', len(names))
            for b in bx: print('   ', b)
            continue
        os.makedirs(os.path.join(OUT, cat), exist_ok=True)
        for b, name in zip(bx, names):
            if not name:
                continue
            res = picture(a, b)
            if not res:
                print('!! empty', cat, name); continue
            img, info = res
            path = os.path.join(OUT, cat, name.replace(' ', '_') + '.jpg')
            img.save(path, quality=86, optimize=True)
            sheet_items.append((cat, name, img))
            report.append((cat, name, b, info, os.path.getsize(path)))
    for r in report:
        print(r)
    if PREVIEW:
        cols = 16
        rows = (len(sheet_items) + cols - 1) // cols
        t = 128
        sheet = Image.new('RGB', (cols * t, rows * t), (200, 200, 200))
        for i, (_, _, img) in enumerate(sheet_items):
            im2 = img.copy(); im2.thumbnail((t - 4, t - 4)); sheet.paste(im2, ((i % cols) * t + 2, (i // cols) * t + 2))
        sheet.save(PREVIEW, quality=85)
    print('total', len(sheet_items), 'bytes', sum(r[4] for r in report))


main()
