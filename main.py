import hashlib
import io
import os
import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image

from predictor import DogPredictor, open_image

ROOT = Path(__file__).parent
MODEL_DIR = Path(os.getenv("MODEL_DIR", ROOT / "model"))
IMAGES_DIR = Path(os.getenv("IMAGES_DIR", ROOT / "raw_data" / "images"))  # optional
FEEDBACK_DIR = Path(os.getenv("FEEDBACK_DIR", ROOT / "feedback"))
ALLOW_FEEDBACK = os.getenv("ALLOW_FEEDBACK", "1") == "1"  # 0 on a public site: no visitor photo is stored
MAX_BYTES = 15 * 1024 * 1024
TOO_LARGE = "This photo is larger than 15MB. Try a smaller one."

NOT_DOG_BELOW = 0.20   # below this: probably no dog in the photo
UNSURE_BELOW = 0.50    # below this: the model is not sure

state = {}
busy = threading.Lock()  # one photo at a time, to keep memory steady


@asynccontextmanager
async def lifespan(app):
    if not (MODEL_DIR / "breeds.tflite").is_file():
        raise RuntimeError(f"No light model in {MODEL_DIR}. Run: python convert.py")
    state["predictor"] = predictor = DogPredictor(MODEL_DIR, ROOT / "data" / "breeds.csv")
    state["by_id"] = {b["id"]: b for b in predictor.breeds}
    yield


app = FastAPI(title="Dog Breed Classifier", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1000)


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isdigit():
            return JSONResponse({"detail": "Upload size is missing."}, 411)
        if int(length) > MAX_BYTES + 100_000:
            return JSONResponse({"detail": TOO_LARGE}, 413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    path = request.url.path
    if path.startswith(("/fonts/", "/vendor/")):
        response.headers["Cache-Control"] = "public, max-age=604800"
    elif not path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache"  # always check for a newer version
    return response


@app.get("/api/health")
def health():
    return {"ok": True, "dog_check": state["predictor"].dog_checker is not None}


def read_upload(file: UploadFile) -> Image.Image:
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, TOO_LARGE)
    try:
        return open_image(data)
    except Exception:
        raise HTTPException(400, "We couldn't read this file. Use a JPG, PNG or WebP photo.")


def get_breed(breed_id):
    breed = state["by_id"].get(breed_id)
    if breed is None:
        raise HTTPException(404, "Breed not found")
    return breed


@app.get("/api/breeds")
def breeds():
    return {"breeds": state["predictor"].breeds, "has_photos": IMAGES_DIR.is_dir(), "feedback": ALLOW_FEEDBACK}


@app.get("/api/breeds/{breed_id}/photo")
def breed_photo(breed_id: str):
    folder = IMAGES_DIR / get_breed(breed_id)["folder"]
    photo = min(folder.glob("*.jpg"), default=None) if folder.is_dir() else None
    if photo is None:
        raise HTTPException(404, "No photo")
    return FileResponse(photo, headers={"Cache-Control": "max-age=86400"})


@app.post("/api/predict")
def predict(file: UploadFile = File(...)):
    with busy:
        result = state["predictor"].predict(read_upload(file))
    if result["dog_score"] is not None and result["dog_score"] < NOT_DOG_BELOW:
        result["status"] = "not_dog"
    elif result["predictions"][0]["score"] < UNSURE_BELOW:
        result["status"] = "unsure"
    else:
        result["status"] = "ok"
    return result


@app.post("/api/feedback")
def feedback(file: UploadFile = File(...), breed_id: str = Form(...)):
    """Save the photo under its correct breed, using the dataset folder names, for retraining later."""
    if not ALLOW_FEEDBACK:
        raise HTTPException(403, "Corrections are turned off on this site.")
    breed = get_breed(breed_id)
    image = read_upload(file)
    buffer = io.BytesIO()
    image.thumbnail((1024, 1024))
    image.save(buffer, "JPEG", quality=92)
    folder = FEEDBACK_DIR / breed["folder"]
    folder.mkdir(parents=True, exist_ok=True)
    name = hashlib.sha256(buffer.getvalue()).hexdigest()[:16] + ".jpg"
    (folder / name).write_bytes(buffer.getvalue())
    return {"saved": True}


app.mount("/", StaticFiles(directory=ROOT / "static", html=True), name="static")
