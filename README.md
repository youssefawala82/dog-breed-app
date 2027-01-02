# Dog Breed Classifier

Upload a photo of a dog and the model tells you which of 120 breeds it looks like. It shows its five best matches, how confident it is in each, and which part of the photo influenced its top choice.

**[Try it live](https://dog-breed-leb.onrender.com)** (it runs on a free server, so the first visit can take a minute or two to load)

![Home page of the app](docs/screenshot.png)

## Results

I trained the model on the [Stanford Dogs](http://vision.stanford.edu/aditya86/ImageNetDogs/) dataset and tested it on the official test set: 8,580 photos that were not used for training or for choosing the final model.

| Metric | Score |
|---|---|
| Correct on the first guess | **80.8%** |
| Correct breed in the top five | **97.6%** |

Many of these breeds look very much alike, which explains the gap between the two numbers. When the first guess is wrong, the right answer is usually close behind it. That is why the app shows five matches instead of one.

## How the model works

The model uses transfer learning. I started with MobileNetV2, a small network that had already learned general visual features from ImageNet, and taught it to tell dog breeds apart.

**Data.** The 12,000 training photos were split into 9,600 for training and 2,400 for validation, with every breed equally represented. Photos are resized to 224 × 224. During training they are also randomly flipped, rotated, zoomed and changed in contrast, so the model doesn't just memorize them.

**Training.** This happened in two phases:

1. **New classifier only.** MobileNetV2 stayed frozen while the new final layers learned the 120 breeds.
2. **Fine-tuning.** I unfroze the last 30 layers, except batch normalization, and continued with a learning rate 100 times smaller (0.00001).

| Validation set | First guess | Top five | Loss |
|---|---|---|---|
| After phase 1 | 79.2% | 97.8% | 0.654 |
| After phase 2 | **81.4%** | **97.9%** | **0.603** |

Training stopped on its own when the validation loss stopped improving, and the version with the lowest loss was kept.

**Architecture.** MobileNetV2, then global average pooling, a 256-unit dense layer, 30% dropout and a 120-way softmax. It has about 2.6 million parameters.

## From notebook to website

The first version of the app ran on TensorFlow and needed up to 1.7 GB of memory, far more than a free server offers. Training needs TensorFlow, but making a prediction doesn't, so I converted the model to TensorFlow Lite. In testing, the app then stayed under 400 MB, and the converted model's scores were nearly identical to the original's.

The app also does three things the classifier can't do alone:

- **Checks that there is a dog.** A breed classifier will name a breed for any photo, even one of a car. A second network, the original MobileNetV2, looks for a dog first.
- **Says when it isn't sure.** If the top score is below 50%, the app warns you and suggests comparing the matches.
- **Shows where it looked.** A Grad-CAM heatmap highlights the areas that counted most toward the top match.

## Limitations

- **It only knows 120 breeds.** A mixed-breed dog, or a breed outside the list, is matched to whatever looks closest.
- **Similar breeds get confused.** In testing, it mistook a Collie for a Shetland Sheepdog and a Norfolk Terrier for a Cairn Terrier.
- **Real-world accuracy may be lower.** The Stanford Dogs photos come from ImageNet, which MobileNetV2 was pretrained on, so the network may have seen some of the test photos before.
- **Confidence is not certainty.** A high score can still be wrong.

## Run it yourself

You need Python 3.13. The trained model is included.

```bash
git clone https://github.com/youssefawala82/dog-breed-app.git
cd dog-breed-app
python -m pip install -r requirements.txt
python -m uvicorn main:app --port 8000
```

Then open http://localhost:8000.

Or with Docker:

```bash
docker build -t dog-breeds .
docker run -p 7860:7860 dog-breeds
```

Then open http://localhost:7860.

## Project structure

| Path | What it does |
|---|---|
| `main.py` | FastAPI server |
| `predictor.py` | Image preparation, prediction and heatmap |
| `model/` | The converted model, the dog check and the class names |
| `data/` | Breed facts, photo links and photo credits |
| `static/` | The website: HTML, CSS and JavaScript, animated with GSAP and Lenis |

On the live site, uploaded photos are analyzed in memory and not saved on the server.

## Credits

- **Dataset:** Khosla, Jayadevaprakash, Yao and Fei-Fei, *Novel Dataset for Fine-Grained Image Categorization*, CVPR 2011.
- **Base model:** Sandler et al., *MobileNetV2: Inverted Residuals and Linear Bottlenecks*, CVPR 2018.
- **Breed photos:** Wikimedia Commons. Each photo's source and license is listed in `data/photos.csv`, with the author where known, and shown in the app.

Built by [youssefawala82](https://github.com/youssefawala82).
