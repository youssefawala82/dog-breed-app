/* All motion lives here: Lenis for scrolling, GSAP for the rest. With "reduce motion" on, final states show right away. */
gsap.registerPlugin(ScrollTrigger);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const lenis = new Lenis({ autoRaf: true, anchors: true });
lenis.on("scroll", ScrollTrigger.update);

const Motion = (() => {
  const q = (s) => document.querySelector(s);
  const D = (seconds) => (calm ? 0 : seconds);
  const ORDER = ["corgi", "saluki", "husky", "basset", "dane"];
  let hero, heroVisible = true, cycle, scanTween, names = {};

  /* ---- Hero dog ---- */
  function startHero(breeds) {
    for (const b of breeds) names[b.id] = b.name;
    const nameOf = (kind) => names[DOGS[kind].id] || "";
    q("#heroDog").innerHTML = '<g transform="scale(-1 1)"></g>'; // face the headline
    hero = new Dog(q("#heroDog g"), ORDER[0]);
    q("#who").textContent = nameOf(ORDER[0]);
    if (calm) return;

    // Walks in while the headline words rise
    gsap.from("h1 .w > span", { yPercent: 110, duration: 0.9, ease: "power4.out", stagger: 0.09 });
    gsap.from(".pick", { opacity: 0, y: 14, duration: 0.5, stagger: 0.08, delay: 0.45 });
    gsap.set(hero, { stride: 16 });
    gsap.timeline()
      .from(hero.root, { x: -620, duration: 1.7, ease: "power1.out" })
      .to(hero, { walk: Math.PI * 6, duration: 1.7, ease: "power1.out" }, 0)
      .to(hero, { stride: 0, duration: 0.3 }, 1.45);

    gsap.to(hero, { wag: 16, duration: 0.17, repeat: -1, yoyo: true, ease: "sine.inOut" });
    gsap.timeline({ repeat: -1, repeatDelay: 2.7, delay: 2 }).to(hero, { lid: 0.08, duration: 0.07 }).to(hero, { lid: 1, duration: 0.1 });

    // Morphs into another breed every few seconds
    cycle = gsap.timeline({ repeat: -1, delay: 3.2 });
    ORDER.forEach((_, i) => {
      const next = ORDER[(i + 1) % ORDER.length], { id, ...shape } = DOGS[next];
      cycle.to("#who", { yPercent: -110, duration: 0.25, ease: "power2.in" }, i * 3.4)
        .to(hero.p, { ...shape, duration: 1.1, ease: "elastic.out(1, 0.62)" }, i * 3.4 + 0.1)
        .call(() => { q("#who").textContent = nameOf(next); }, null, i * 3.4 + 0.27)
        .fromTo("#who", { yPercent: 110 }, { yPercent: 0, duration: 0.35, ease: "power3.out", immediateRender: false }, i * 3.4 + 0.3)
        .to({}, { duration: 0.01 }, (i + 1) * 3.4 - 0.01);
    });

    // Head follows the pointer
    const look = gsap.quickTo(hero, "look", { duration: 0.6, ease: "power2" });
    addEventListener("pointermove", (e) => look(gsap.utils.clamp(-14, 14, (e.clientY / innerHeight - 0.45) * 34)), { passive: true });
    gsap.ticker.add(() => { if (heroVisible) hero.draw(); });
    ScrollTrigger.create({ trigger: ".hero", start: "top top", end: "bottom top", onToggle: (t) => heroDog(t.isActive && !q("#intro").hidden) });
  }
  function heroDog(on) {
    heroVisible = on;
    cycle?.paused(!on);
  }

  /* ---- How it works ---- */
  function startHow() {
    q("#howDog").innerHTML = '<g transform="scale(-1 1)"></g>';
    new Dog(q("#howDog g"), "husky");
    const steps = gsap.utils.toArray(".step");
    const show = (i) => {
      const o = { duration: D(0.6), ease: "power2.inOut", overwrite: "auto" };
      gsap.to(".px", { opacity: i === 0 ? 1 : 0, ...o });
      gsap.to(".glow", { opacity: i === 1 ? 1 : 0, ...o });
      const small = innerWidth <= 860;
      gsap.to("#frame", { scale: i === 2 ? (small ? 0.42 : 0.52) : 1, yPercent: i === 2 ? (small ? -30 : -32) : 0, ...o });
      gsap.to("#race", { autoAlpha: i === 2 ? 1 : 0, ...o });
      if (i === 2) gsap.fromTo("#race .bar i", { scaleX: 0 }, { scaleX: 1, duration: D(0.9), stagger: D(0.08), delay: D(0.25), ease: "power3.out", overwrite: true });
    };
    gsap.set(".px", { opacity: 1 });
    steps.forEach((step, i) => ScrollTrigger.create({
      trigger: step, start: "top 55%", end: "bottom 55%",
      onToggle: (t) => t.isActive && show(i),
    }));
    if (calm) return;
    gsap.fromTo(".leash", { clipPath: "inset(0% -20px 100% -20px)" }, {
      clipPath: "inset(0% -20px 0% -20px)", ease: "none",
      scrollTrigger: { trigger: ".steps", start: "top 60%", end: "bottom bottom", scrub: true },
    });
  }

  /* ---- Breeds ---- */
  function startBreeds() {
    ScrollTrigger.create({ trigger: ".hero", start: "top -40", end: "max", toggleClass: { targets: "#top", className: "solid" } });
    if (calm) return;
    gsap.from("#sizes svg", {
      xPercent: -60, opacity: 0, duration: 0.8, stagger: 0.1, ease: "power3.out",
      scrollTrigger: { trigger: "#sizes", start: "top 85%", once: true },
    });
  }
  let cardTriggers = [];
  function cards() {
    cardTriggers.forEach((t) => t.kill());
    cardTriggers = [];
    if (!calm) {
      const items = gsap.utils.toArray("#grid li");
      gsap.set(items, { opacity: 0, y: 28 });
      cardTriggers = ScrollTrigger.batch(items, {
        start: "top 96%", once: true,
        onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.45, stagger: 0.04, ease: "power2.out", overwrite: true }),
      });
    }
    refresh();
  }
  function sizeDog(label, dog) {
    if (calm) return;
    const wag = gsap.to(dog, { wag: 22, duration: 0.13, repeat: -1, yoyo: true, paused: true, onUpdate: () => dog.draw() });
    label.addEventListener("pointerenter", () => wag.play());
    label.addEventListener("pointerleave", () => wag.pause(0));
  }

  /* ---- Photo and result ---- */
  function photoIn() {
    gsap.fromTo("#shot", { clipPath: "inset(48% 48% 48% 48% round 28px)" }, { clipPath: "inset(0% 0% 0% 0% round 28px)", duration: D(0.8), ease: "power4.inOut", clearProps: "clipPath", overwrite: true });
  }
  function scan(on) {
    scanTween?.kill();
    gsap.set("#scan", { autoAlpha: 0 });
    if (on && !calm) scanTween = gsap.fromTo("#scan", { autoAlpha: 1, yPercent: -100 }, { yPercent: 294, duration: 1.1, ease: "sine.inOut", repeat: -1, delay: 0.5 });
  }
  function swing() {
    if (!calm) gsap.fromTo(".tag", { rotation: 16 }, { rotation: 0, duration: 1.6, ease: "elastic.out(1.1, 0.28)", overwrite: true });
  }
  function answerIn() {
    if (calm) return;
    const n = q(".tag bdi"), text = n.textContent, target = parseInt(text.replace(/\D/g, ""), 10), count = { v: 0 };
    n.textContent = "0%";
    gsap.timeline()
      .from(".card", { y: 50, opacity: 0, duration: 0.5, ease: "power3.out" })
      .from(".tag", { y: -170, duration: 0.55, ease: "bounce.out" }, 0.25)
      .to(count, { v: target, duration: 0.8, ease: "power2.out", onUpdate: () => { n.textContent = Math.round(count.v) + "%"; }, onComplete: () => { n.textContent = text; } }, 0.3)
      .fromTo(".tag", { rotation: 15 }, { rotation: 0, duration: 1.7, ease: "elastic.out(1.1, 0.28)", immediateRender: false }, 0.65)
      .from(".name > *", { opacity: 0, x: -24, duration: 0.4, stagger: 0.07 }, 0.4)
      .from("#answer .meter i", { scale: 0, duration: 0.3, stagger: 0.03, ease: "back.out(2)" }, 0.55)
      .from("#answer .bar i", { scaleX: 0, duration: 0.8, stagger: 0.07, ease: "power3.out" }, 0.55);
  }

  /* ---- Helpers ---- */
  const fade = (el) => gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: D(0.4), overwrite: true });
  const dropzone = (on) => gsap.to("#dropzone", { autoAlpha: on ? 1 : 0, duration: D(0.15), overwrite: true });
  const lock = (on) => (on ? lenis.stop() : lenis.start());
  function dialog(el) {
    lock(true);
    if (!calm) gsap.fromTo(el, { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: "power3.out", clearProps: "all" });
  }
  const toTop = () => lenis.scrollTo(0, { immediate: true, force: true });
  let pending;
  function refresh() { clearTimeout(pending); pending = setTimeout(() => ScrollTrigger.refresh(), 60); }

  function start(breeds) {
    startHero(breeds); startHow(); startBreeds();
    document.fonts.ready.then(refresh);
    new ResizeObserver(refresh).observe(q("#identify"));
  }
  return { start, heroDog, cards, sizeDog, photoIn, scan, swing, answerIn, fade, dropzone, lock, dialog, toTop, refresh };
})();
