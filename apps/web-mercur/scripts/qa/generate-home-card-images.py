"""Rebuild curated CoVie thumbnails from checked-in originals (authoring only, Pillow).
Run with Python from any directory; no network or runtime image service is used.
"""
from pathlib import Path
import hashlib
from PIL import Image, ImageOps

STUDIO = Path(__file__).resolve().parents[2] / "public" / "studio"
DEST = STUDIO / "cards"
# Registry matches the known public artwork used on the Home category rail/product fallbacks.
SOURCES = (
    "cat-apparel.jpg", "cat-bakery-dessert.jpg", "cat-coffee-milktea.jpg", "cat-cooked-meal.jpg",
    "cat-fruits.webp", "cat-home-care.jpg", "cat-juice-smoothie.jpg", "cat-pet-care.webp",
    "cat-rice-grains.jpg", "cat-tech-technology.webp", "cat-shoes-accessories.webp", "cat-tea-beans.jpg", "item-cleaning.jpg",
    "item-fruits.jpg", "item-pantry.png", "item-produce.png", "item-service.png", "item-shelf.png",
)
ALIASES = {"need-fresh.jpg": "item-produce.png", "need-services.jpg": "item-service.png", "need-resale.jpg": "item-shelf.png"}
WIDE = {"item-produce.png", "item-service.png", "item-shelf.png", "item-fruits.jpg", "item-cleaning.jpg", "cat-rice-grains.jpg"}

def main():
    for alias, source in ALIASES.items():
        if hashlib.sha256((STUDIO / alias).read_bytes()).digest() != hashlib.sha256((STUDIO / source).read_bytes()).digest():
            raise ValueError(f"Alias no longer matches: {alias}")
    DEST.mkdir(exist_ok=True)
    for filename in SOURCES:
        with Image.open(STUDIO / filename) as src:
            img = ImageOps.exif_transpose(src).convert("RGB")
            for width in ((240, 480, 864) if filename in WIDE else (240, 480)):
                assert width <= img.width
                sized = img.resize((width, round(img.height * width / img.width)), Image.Resampling.LANCZOS)
                sized.save(DEST / f"{Path(filename).stem}-{width}.webp", format="WEBP", quality=88, method=6)
if __name__ == "__main__":
    main()
