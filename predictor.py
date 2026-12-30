"""Everything about the model: loading, prediction, heatmap, and the "is this a dog?" check. No TensorFlow needed."""
import base64
import csv
import io
import json
import threading
from pathlib import Path

import numpy as np
from ai_edge_litert.interpreter import Interpreter
from PIL import Image, ImageOps

SIZE = 224
MAX_PIXELS = 60_000_000     # as uploaded
MAX_DECODED = 16_000_000    # after JPEG fast decoding; keeps memory under 512MB
# Dog classes inside ImageNet (breeds + dingo, dhole and African hunting dog)
IMAGENET_DOGS = list(range(151, 269)) + [273, 274, 275]


def open_image(data: bytes) -> Image.Image:
    """Open the image, fix phone rotation, and put transparent images on white."""
    image = Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP", "GIF", "BMP"])
    if image.width * image.height > MAX_PIXELS:  # checked before decoding, so huge images can't fill memory
        raise ValueError("Image has too many pixels")
    image.draft("RGB", (1000, 1000))  # faster decoding of large phone photos
    if image.width * image.height > MAX_DECODED:
        raise ValueError("Image has too many pixels")
    image = ImageOps.exif_transpose(image)
    if image.mode == "RGB":
        return image
    image = image.convert("RGBA")
    background = Image.new("RGBA", image.size, "white")
    return Image.alpha_composite(background, image).convert("RGB")


def resize(image: np.ndarray) -> np.ndarray:
    """Same result as tf.image.resize (bilinear), which was used in training."""
    def axis(length):
        position = np.clip((np.arange(SIZE) + 0.5) * length / SIZE - 0.5, 0, length - 1)
        low = np.floor(position).astype(int)
        return low, np.minimum(low + 1, length - 1), (position - low).astype(np.float32)

    y0, y1, fy = axis(image.shape[0])
    x0, x1, fx = axis(image.shape[1])
    fx, fy = fx[None, :, None], fy[:, None, None]
    top, bottom = image[y0], image[y1]
    top = top[:, x0] * (1 - fx) + top[:, x1] * fx
    bottom = bottom[:, x0] * (1 - fx) + bottom[:, x1] * fx
    return (top * (1 - fy) + bottom * fy).astype(np.float32)[None]


def softmax(x):
    e = np.exp(x - x.max())
    return e / e.sum()


class Lite:
    def __init__(self, path):
        self.net = Interpreter(model_path=str(path), num_threads=1)
        self.net.allocate_tensors()
        self.input = self.net.get_input_details()[0]["index"]
        self.output = self.net.get_output_details()[0]["index"]
        self.lock = threading.Lock()

    def __call__(self, x):
        with self.lock:  # one request at a time per network
            self.net.set_tensor(self.input, x)
            self.net.invoke()
            return self.net.get_tensor(self.output)[0]


class DogPredictor:
    def __init__(self, model_dir: Path, breeds_csv: Path):
        self.body = Lite(model_dir / "breeds.tflite")
        with np.load(model_dir / "head.npz") as head:
            self.w1, self.b1, self.w2, self.b2 = (head[k] for k in ("w1", "b1", "w2", "b2"))
        check = model_dir / "dog_check.tflite"
        self.dog_checker = Lite(check) if check.is_file() else None
        self.class_names = json.loads((model_dir / "class_names.json").read_text(encoding="utf-8"))
        self.breeds = self._load_breeds(breeds_csv)

    def _load_breeds(self, breeds_csv):
        with open(breeds_csv, encoding="utf-8-sig", newline="") as f:
            info = {row["wnid"]: row for row in csv.DictReader(f)}
        photos = {}  # freely licensed photos on Wikimedia Commons, with their credits
        photos_csv = breeds_csv.with_name("photos.csv")
        if photos_csv.is_file():
            with open(photos_csv, encoding="utf-8-sig", newline="") as f:
                photos = {row.pop("wnid"): row for row in csv.DictReader(f)}
        breeds = []
        for folder in self.class_names:
            wnid, name = folder.split("-", 1)
            label = name.replace("_", " ")
            row = info.get(wnid, {})
            breeds.append({
                "id": wnid,
                "folder": folder,
                "label": label,
                "name": row.get("name") or label,
                "origin": row.get("origin", ""),
                "size": int(row.get("size") or 0),
                "energy": int(row.get("energy") or 0),
                "grooming": int(row.get("grooming") or 0),
                "traits": [t.strip() for t in row.get("traits", "").split(",") if t.strip()],
                "wild": row.get("wild") == "1",
                "photo": photos.get(wnid),
            })
        return breeds

    def scores(self, x):
        """Breed probabilities and the Grad-CAM map (0-1) for one prepared photo."""
        features = self.body(x)                          # 7 x 7 x 1280
        hidden = np.maximum(features.mean((0, 1)) @ self.w1 + self.b1, 0)
        logits = hidden @ self.w2 + self.b2
        # Gradient of the winning breed with respect to each feature, worked out by hand
        weights = self.w1 @ (self.w2[:, logits.argmax()] * (hidden > 0))
        cam = np.maximum(features @ weights, 0)
        return softmax(logits), cam / cam.max() if cam.max() > 0 else cam

    @staticmethod
    def _heatmap_png(cam):
        """Transparent PNG to lay over the original photo."""
        heat = Image.fromarray((cam * 255).astype(np.uint8)).resize((SIZE, SIZE), Image.BICUBIC)
        h = np.asarray(heat, dtype=np.float32) / 255
        rgba = np.zeros((SIZE, SIZE, 4), dtype=np.uint8)
        rgba[..., 0] = 255
        rgba[..., 1] = (230 * (1 - h)).astype(np.uint8)
        rgba[..., 3] = (np.clip(h - 0.2, 0, 0.6) * 255).astype(np.uint8)
        buffer = io.BytesIO()
        Image.fromarray(rgba).save(buffer, "PNG")
        return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()

    def predict(self, image: Image.Image, top=5):
        x = resize(np.asarray(image))
        probs, cam = self.scores(x)
        dog_score = None
        if self.dog_checker is not None:
            dog_score = float(self.dog_checker(x)[IMAGENET_DOGS].sum())
        order = np.argsort(probs)[::-1][:top]
        return {
            "predictions": [{"id": self.breeds[i]["id"], "score": float(probs[i])} for i in order],
            "dog_score": dog_score,
            "heatmap": self._heatmap_png(cam),
        }
