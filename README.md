# What breed is this dog?

A small app on top of a Stanford Dogs model (MobileNetV2, 120 breeds). FastAPI backend, plain HTML/CSS/JS frontend with no build step. GSAP (animation) and Lenis (smooth scrolling) are bundled in `static/vendor`.

## Run it on Windows

Double-click `start.bat`. The first time, it copies the trained model from your project's `results` folder, turns it into the light version, and starts the app.

## Run it by hand

```
python -m pip install -r requirements.txt
python convert.py                              # once, needs TensorFlow
python -m uvicorn main:app --port 8000
```

`convert.py` needs `stanford_dogs_model.keras` and `class_names.json` in `results`. It creates `model` (the light model, checked against the original) and `upload-to-github` (a clean copy for the website). Run it again after retraining.

## Breed photos

`data/photos.csv` links each breed to a photo on Wikimedia Commons, with its author and license. The app shows the credit under the photo; keep it there. If you change a photo, update its credit too. Photos need an internet connection.

## Files

| File | Purpose |
|---|---|
| `main.py` | API and confidence limits (`NOT_DOG_BELOW`, `UNSURE_BELOW`) |
| `predictor.py` | Light model, prediction, Grad-CAM |
| `convert.py` | Turns the trained model into the light one |
| `data/photos.csv` | Breed photo links and credits |
| `data/breeds.csv` | Breed names and facts, edit freely |
| `static/index.html`, `style.css` | Page and design |
| `static/app.js` | Upload, results, history, breed guide |
| `static/motion.js` | All motion: GSAP and Lenis |
| `static/dog.js` | The drawn dog and each breed's measurements |
| `feedback/` | Corrected photos in dataset folder names, ready for retraining |

## API

- `POST /api/predict` (field `file`)
- `GET /api/breeds` and `GET /api/breeds/{id}/photo`
- `POST /api/feedback` (fields `file` and `breed_id`)

Interactive docs: http://localhost:8000/docs

## Deploy

TensorFlow is not needed on the server, so the app fits a free 512MB host.

1. Put the contents of `upload-to-github` in a GitHub repository.
2. On Render: New > Web Service, choose the repository, and pick the Free instance type. It uses the `Dockerfile`.

- Visitor photos are analysed in memory and not saved: corrections are off (`ALLOW_FEEDBACK=0`).
- Health check: `GET /api/health`
