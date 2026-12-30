const $ = (id) => document.getElementById(id);
const SIZES = ["", "Tiny", "Small", "Medium", "Large", "Giant"];
const LEVELS = ["", "Very low", "Low", "Medium", "High", "Very high"];
const HISTORY_KEY = "dog-history";

let breeds = [], byId = {}, hasPhotos = false, canCorrect = false;
let current = null; // { file, photo, result, selected }
let requestNo = 0;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pct = (n) => (n >= 0.995 ? "99%+" : n < 0.01 ? "<1%" : Math.round(n * 100) + "%");
const photoUrl = (b) => b.photo?.url || (hasPhotos ? `/api/breeds/${b.id}/photo` : "");
const creditHtml = (b) => (b.photo
  ? `<p class="credit">Photo: <a href="${esc(b.photo.page)}" target="_blank" rel="noopener">${esc(b.photo.author || "see source")}</a>, ${esc(b.photo.license)}, via Wikimedia Commons</p>`
  : "");

async function api(url, options) {
  let res;
  try { res = await fetch(url, options); }
  catch { throw new Error("Can't reach the server. Check that it's running, then try again."); }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : "Something went wrong on the server. Try again.");
  }
  return res.json();
}

// Photo still can't load: hide it and its credit instead of showing a broken icon
addEventListener("error", (e) => {
  if (!e.target.matches?.("img[data-breed]")) return;
  const img = e.target, tries = +(img.dataset.tries || 0);
  if (tries < 3) { // Wikimedia can refuse a burst of requests: wait a little and ask again
    img.dataset.tries = tries + 1;
    setTimeout(() => { img.src = img.src; }, 1500 * (tries + 1) + Math.random() * 1500);
    return;
  }
  img.hidden = true;
  if (img.nextElementSibling?.matches(".credit")) img.nextElementSibling.hidden = true;
}, true);

/* ---------- Breed facts ---------- */
const meter = (n) =>
  `<span class="meter" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</span>${LEVELS[n]}`;

function factsHtml(b) {
  return `
    ${photoUrl(b) ? `<img class="breed-photo" data-breed src="${esc(photoUrl(b))}" alt="${esc(b.name)}">${creditHtml(b)}` : ""}
    <dl class="facts">
      <dt>Origin</dt><dd>${esc(b.origin)}</dd>
      <dt>Size</dt><dd>${SIZES[b.size]}</dd>
      <dt>Energy</dt><dd>${meter(b.energy)}</dd>
      <dt>Grooming</dt><dd>${meter(b.grooming)}</dd>
      <dt>Traits</dt><dd>${esc(b.traits.join(", "))}</dd>
    </dl>`;
}
const wildHtml = (b) => (b.wild ? `<span class="wild">Wild animal, not a pet</span>` : "");

/* ---------- Prediction ---------- */
function showPhoto(src) {
  $("photo").src = src;
  $("error").hidden = true;
  $("intro").hidden = true;
  $("work").hidden = false;
  setHeat(false);
  Motion.toTop();
  Motion.heroDog(false);
}

function reset() {
  requestNo++;
  current = null;
  $("file").value = "";
  $("intro").hidden = false;
  $("work").hidden = true;
  Motion.scan(false);
  Motion.heroDog(true);
  Motion.refresh();
}

function setHeat(on) {
  $("heat").hidden = !on;
  $("heatBtn").setAttribute("aria-pressed", on);
  if (on) { fitHeat(); Motion.fade($("heat")); }
}
// The heatmap must cover the photo exactly
function fitHeat() {
  $("heat").style.width = $("photo").clientWidth + "px";
  $("heat").style.height = $("photo").clientHeight + "px";
}
addEventListener("resize", () => $("heat").hidden || fitHeat());

// Large phone photos are shrunk here first: faster upload, and less work for the server
async function shrink(file) {
  const MAX = 1280;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = MAX / Math.max(bitmap.width, bitmap.height);
    if (scale >= 1 && file.size < 2e6) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * Math.min(scale, 1));
    canvas.height = Math.round(bitmap.height * Math.min(scale, 1));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.92));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch { return file; } // the browser can't read it: let the server decide
}

async function identify(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) return fail("This file isn't a photo. Choose a JPG, PNG or WebP.");
  const mine = ++requestNo;
  current = null;
  showPhoto(URL.createObjectURL(file));
  $("heatBtn").disabled = $("saveCard").disabled = true;
  $("answer").hidden = true;
  $("loading").hidden = false;
  Motion.photoIn();
  Motion.scan(true);
  file = await shrink(file);
  if (mine !== requestNo) return;
  const form = new FormData();
  form.append("file", file);
  try {
    const result = await api("/api/predict", { method: "POST", body: form });
    if (mine !== requestNo) return; // another photo was chosen meanwhile
    openEntry({ file, result });
    saveHistory(result);
  } catch (e) {
    if (mine === requestNo) fail(e.message);
  }
}

function fail(message) {
  reset();
  $("error").textContent = message;
  $("error").hidden = false;
  Motion.toTop();
}

function openEntry(entry) {
  const { result } = entry;
  current = { ...entry, selected: result.predictions[0].id, sent: false };
  $("heat").src = result.heatmap || "";
  $("heatBtn").disabled = !result.heatmap;
  $("saveCard").disabled = result.status === "not_dog";
  $("loading").hidden = true;
  $("answer").hidden = false;
  renderAnswer();
  Motion.scan(false);
  Motion.answerIn();
  explain(result, $("photo").src);
  Motion.refresh();
}

// "How it works" uses the visitor's photo instead of the drawn dog
function explain(result, photo) {
  $("howDog").hidden = $("glow").hidden = !!photo;
  $("howPhoto").hidden = $("howHeat").hidden = !photo;
  if (photo) { $("howPhoto").src = photo; $("howHeat").src = result.heatmap; }
  $("race").innerHTML = result.predictions.map((p) => `
    <div><span>${esc(byId[p.id].name)}</span><bdi>${esc(pct(p.score))}</bdi>
    <span class="bar"><i style="width:${Math.max(p.score * 100, 1)}%"></i></span></div>`).join("");
}

const NOTES = {
  not_dog: ["We can't see a dog in this photo", "The result below is only the closest lookalike. Try a clearer photo of the dog."],
  unsure: ["The model isn't sure about this one", "The dog may be a mix, or the photo unclear. Compare the matches below."],
};

function renderAnswer() {
  const { result, selected } = current;
  const b = byId[selected];
  const score = result.predictions.find((p) => p.id === selected).score;
  const note = NOTES[result.status];
  $("answer").innerHTML = `
    ${note ? `<div class="note"><strong>${note[0]}</strong>${note[1]}</div>` : ""}
    <article class="card">
      <div class="collar"></div>
      <div class="head">
        <div class="tag"><bdi>${esc(pct(score))}</bdi><small>confidence</small></div>
        <div class="name"><h2>${esc(b.name)}</h2>${wildHtml(b)}</div>
      </div>
      ${factsHtml(b)}
      <div class="others">
        <h3>Top 5 matches</h3>
        ${result.predictions.map((p) => `
          <button type="button" data-id="${p.id}" aria-pressed="${p.id === selected}">
            <span>${esc(byId[p.id].name)}</span><bdi>${esc(pct(p.score))}</bdi>
            <span class="bar"><i style="width:${Math.max(p.score * 100, 1)}%"></i></span>
          </button>`).join("")}
      </div>
      ${canCorrect && current.file && result.status !== "not_dog" ? fixHtml() : ""}
    </article>`;
}

/* ---------- Correct the result ---------- */
function fixHtml() {
  if (current.sent) return `<div class="fix"><p>Thanks! The photo was saved to the feedback folder to improve the model.</p></div>`;
  const top = byId[current.result.predictions[0].id];
  const options = [...breeds].sort((a, b) => a.name.localeCompare(b.name))
    .map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join("");
  return `<div class="fix">
    <div class="q"><p>Is ${esc(top.name)} correct?</p>
      <button type="button" id="yes">Yes</button><button type="button" id="no" aria-expanded="false">No, correct it</button></div>
    <form id="fixForm" hidden><label>Correct breed<select id="correct" required><option value="">Choose a breed</option>${options}</select></label>
      <button class="main">Save correction</button></form>
    <p class="small" id="fixNote">Answering saves a copy of the photo on the server for retraining.</p></div>`;
}

async function sendFix(id) {
  const entry = current;
  const form = new FormData();
  form.append("file", entry.file);
  form.append("breed_id", id);
  try {
    await api("/api/feedback", { method: "POST", body: form });
    entry.sent = true;
    if (current === entry) renderAnswer();
  } catch (e) { if (current === entry) $("fixNote").textContent = e.message; }
}

$("answer").addEventListener("click", (e) => {
  const option = e.target.closest("[data-id]");
  if (option) {
    current.selected = option.dataset.id;
    renderAnswer();
    Motion.swing();
    document.querySelector(`#answer [data-id="${current.selected}"]`).focus({ preventScroll: true });
  } else if (e.target.id === "yes") sendFix(current.result.predictions[0].id);
  else if (e.target.id === "no") { $("fixForm").hidden = false; e.target.setAttribute("aria-expanded", true); $("correct").focus(); Motion.refresh(); }
});
$("answer").addEventListener("submit", (e) => { e.preventDefault(); sendFix($("correct").value); });

/* ---------- History (stays in this browser) ---------- */
const readHistory = () => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch { return []; } };

async function saveHistory(result) {
  const img = $("photo");
  await img.decode().catch(() => {});
  if (!img.naturalWidth) return;
  const scale = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth * scale;
  canvas.height = img.naturalHeight * scale;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const list = [{ photo: canvas.toDataURL("image/jpeg", 0.8), result }, ...readHistory()].slice(0, 12);
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); } catch { /* storage is full */ }
  renderHistory();
}

function renderHistory() {
  const list = readHistory().filter((h) => byId[h.result.predictions[0].id]);
  $("history").hidden = !list.length;
  Motion.refresh();
  $("historyList").innerHTML = list.map((h, i) => {
    const p = h.result.predictions[0];
    const name = h.result.status === "not_dog" ? "Not a dog" : byId[p.id].name;
    return `<li><button type="button" data-i="${i}"><img src="${esc(h.photo)}" alt=""><span>${esc(name)}</span></button></li>`;
  }).join("");
  $("historyList").onclick = (e) => {
    const btn = e.target.closest("[data-i]");
    if (!btn) return;
    requestNo++;
    showPhoto(list[btn.dataset.i].photo);
    Motion.photoIn();
    openEntry({ result: list[btn.dataset.i].result });
  };
}
$("clear").onclick = () => { localStorage.removeItem(HISTORY_KEY); renderHistory(); };

/* ---------- Shareable card ---------- */
$("saveCard").onclick = async () => {
  const { result } = current;
  const b = byId[result.predictions[0].id];
  await document.fonts.load("700 64px Baloo", "Dog");
  const c = document.createElement("canvas");
  c.width = 1080; c.height = 1350;
  const x = c.getContext("2d");
  x.fillStyle = "#dceb45"; x.fillRect(0, 0, 1080, 1350);
  const img = $("photo"), W = 1080, H = 960;
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * s, h = img.naturalHeight * s;
  x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip();
  x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); x.restore();
  x.fillStyle = "#c8322a"; x.fillRect(0, H, W, 44);
  x.fillStyle = "#ffffff"; x.strokeStyle = "#14302a"; x.lineWidth = 8;
  x.beginPath(); x.arc(890, H + 160, 120, 0, 7); x.fill(); x.stroke();
  x.fillStyle = "#14302a"; x.textAlign = "center";
  x.font = "700 68px Baloo"; x.fillText(pct(result.predictions[0].score), 890, H + 182);
  x.textAlign = "left";
  let size = 80;
  do { x.font = `700 ${size}px Baloo`; size -= 4; } while (x.measureText(b.name).width > 660);
  x.fillText(b.name, 60, H + 165);
  x.font = "600 44px Baloo"; x.fillText(b.origin, 60, H + 235);
  x.font = "600 36px Baloo"; x.fillText(b.traits.join(", "), 60, H + 325, 960);
  const a = document.createElement("a");
  a.download = `${b.name.replace(/\W+/g, "-")}.png`;
  a.href = c.toDataURL("image/png");
  a.click();
};

/* ---------- Breed guide ---------- */
const norm = (s) => s.toLowerCase().replace(/[-_]/g, " ");

const FIGURES = [["tiny", 0.62], ["corgi", 0.8], ["basset", 0.92], ["husky", 1.02], ["dane", 1.12]];

function renderSizes() {
  $("sizes").innerHTML = FIGURES.map((_, i) => `
    <label><input type="radio" name="size" value="${i + 1}"><span>${SIZES[i + 1]}</span><svg aria-hidden="true"></svg></label>`).join("");
  document.querySelectorAll("#sizes svg").forEach((svg, i) => {
    const [kind, scale] = FIGURES[i], dog = new Dog(svg, kind), box = dog.root.getBBox();
    dog.root.setAttribute("transform", `scale(${scale})`);
    svg.setAttribute("viewBox", [box.x, box.y, box.width, -box.y].map((n) => n * scale).join(" "));
    svg.parentNode.style.flexGrow = Math.round(box.width * scale);
    Motion.sizeDog(svg.parentNode, dog);
  });
}

function renderGrid() {
  const q = norm($("search").value.trim()), size = document.querySelector("#sizes :checked")?.value;
  const list = breeds.filter((b) =>
    (!q || norm(`${b.name} ${b.label} ${b.origin}`).includes(q)) && (!size || b.size === +size));
  $("count").innerHTML = `${list.length} ${list.length === 1 ? "breed" : "breeds"}${size ? ' <button type="button" class="link" id="allSizes">All sizes</button>' : ""}`;
  $("grid").innerHTML = list.length ? list.map((b) => `
    <li><button type="button" data-id="${b.id}">
      ${photoUrl(b) ? `<img data-breed loading="lazy" src="${esc(photoUrl(b))}" alt="">` : ""}
      <b>${esc(b.name)}</b><span>${SIZES[b.size]}, ${esc(b.origin)}</span></button></li>`).join("")
    : `<li class="empty">None of the 120 breeds match. Try another name or size.</li>`;
  Motion.cards();
}
$("search").oninput = $("sizes").onchange = renderGrid;
$("count").onclick = (e) => {
  if (e.target.id !== "allSizes") return;
  document.querySelector("#sizes :checked").checked = false;
  renderGrid();
};
$("grid").onclick = (e) => {
  const btn = e.target.closest("[data-id]");
  if (!btn) return;
  const b = byId[btn.dataset.id];
  $("dialogBody").innerHTML = `<h2 id="dialogTitle">${esc(b.name)}</h2>${wildHtml(b)}
    ${factsHtml(b)}<form method="dialog"><button class="main">Close</button></form>`;
  $("dialog").showModal();
  Motion.dialog($("dialog"));
};
$("dialog").onclose = () => Motion.lock(false);
$("dialog").onclick = (e) => { if (e.target === $("dialog")) $("dialog").close(); };

/* ---------- Photo input ---------- */
$("file").onchange = (e) => identify(e.target.files[0]);
$("again").onclick = () => { reset(); $("file").click(); };
$("heatBtn").onclick = () => setHeat($("heat").hidden);
addEventListener("paste", (e) => {
  const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
  if (file) identify(file);
});
addEventListener("dragover", (e) => { e.preventDefault(); Motion.dropzone(true); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) Motion.dropzone(false); });
addEventListener("drop", (e) => { e.preventDefault(); Motion.dropzone(false); identify(e.dataTransfer.files[0]); });

(async () => {
  renderSizes();
  try {
    const data = await api("/api/breeds");
    breeds = data.breeds; hasPhotos = data.has_photos; canCorrect = data.feedback;
    byId = Object.fromEntries(breeds.map((b) => [b.id, b]));
    // Sample ranking until a photo is uploaded
    const example = [["n02110185", 0.86], ["n02109961", 0.09], ["n02110063", 0.03], ["n02111889", 0.01], ["n02091467", 0.01]];
    if (example.every(([id]) => byId[id])) explain({ predictions: example.map(([id, score]) => ({ id, score })) });
    renderGrid(); renderHistory();
    Motion.start(breeds);
  } catch (e) { Motion.start([]); fail(e.message); }
})();
