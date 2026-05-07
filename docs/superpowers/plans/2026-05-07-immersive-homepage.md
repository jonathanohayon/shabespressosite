# Immersive Homepage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add three sensory layers to the Shabespresso homepage (magnetic cursor, light scroll cinematic, 3D capsule on product hover) without touching the Hyp checkout funnel.

**Architecture:** Additive — current section structure (Hero → Features → Products → CTA) is preserved. Three new client components (`MagneticCursor`, `MagneticButton`, `Product3DCapsule`) are layered onto existing files. Three.js is dynamic-imported so the initial bundle stays unchanged. Mobile/tactile and `prefers-reduced-motion` users get the existing experience untouched.

**Tech Stack:** Next.js 16 (App Router) · React 19 · Framer Motion (existing) · Tailwind 4 · `three` + `@react-three/fiber` + `@react-three/drei` (new) · Playwright + `@axe-core/playwright` + `lighthouse` (devDeps for testing)

---

## File Structure

**New files:**
- `components/MagneticCursor.tsx` — global cursor (point + spring ring)
- `components/MagneticButton.tsx` — wrapper that pulls inner content toward the mouse
- `components/Product3DCapsule.tsx` — react-three-fiber scene (capsule + steam sparkles)
- `playwright.config.ts` — e2e test config
- `tests/e2e/magnetic.spec.ts` — cursor + button behavior
- `tests/e2e/scroll-cine.spec.ts` — hero scroll-scrub
- `tests/e2e/product-3d.spec.ts` — capsule hover behavior
- `tests/e2e/a11y.spec.ts` — axe-core scan on home
- `scripts/test-perf.mjs` — Lighthouse CI runner

**Modified files:**
- `app/[locale]/layout.tsx` — mount `<MagneticCursor>` at root
- `app/globals.css` — variables, cursor visibility CSS, reduced-motion overrides
- `components/HeroSection.tsx` — video scrub-on-scroll + 3-layer parallax
- `components/AnimatedSection.tsx` — accept refined reveal props (stagger, blur, y, easing)
- `components/ProductCard.tsx` — crossfade image ↔ `Product3DCapsule` on hover
- `lib/products.ts` — add `accentColor` field per product
- `package.json` — deps + scripts

**Branch:** `feat/immersive-homepage` (single feature branch, three logical lots, manual checkpoint before each merge to main).

---

## Task 0: Branch + dependencies

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Create feature branch**

```bash
cd /Users/jonathanohayon/Desktop/shabespressosite
git checkout -b feat/immersive-homepage
```

- [ ] **Step 2: Install runtime + dev dependencies**

```bash
npm install three @react-three/fiber @react-three/drei
npm install -D @types/three @playwright/test @axe-core/playwright lighthouse
npx playwright install chromium
```

- [ ] **Step 3: Add npm scripts**

Edit `package.json`, replace the `scripts` block:

```json
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "eslint",
  "test:e2e": "playwright test",
  "test:a11y": "playwright test tests/e2e/a11y.spec.ts",
  "test:perf": "node scripts/test-perf.mjs"
}
```

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add three.js + playwright + lighthouse for immersive homepage"
```

---

## Task 1: Playwright config + first failing test

**Files:**
- Create: `playwright.config.ts`
- Create: `tests/e2e/magnetic.spec.ts`

- [ ] **Step 1: Write Playwright config**

Create `playwright.config.ts`:

```ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium-desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
```

- [ ] **Step 2: Write failing test for magnetic cursor presence**

Create `tests/e2e/magnetic.spec.ts`:

```ts
import { test, expect } from "@playwright/test";

test.describe("magnetic cursor", () => {
  test("ring + dot are mounted on desktop", async ({ page }) => {
    await page.goto("/fr");
    await expect(page.getByTestId("magnetic-cursor-ring")).toBeAttached();
    await expect(page.getByTestId("magnetic-cursor-dot")).toBeAttached();
  });

  test("ring follows mouse position", async ({ page }) => {
    await page.goto("/fr");
    await page.mouse.move(400, 300);
    await page.waitForTimeout(400);
    const ring = page.getByTestId("magnetic-cursor-ring");
    const transform = await ring.evaluate(
      (el) => getComputedStyle(el).transform,
    );
    expect(transform).not.toBe("none");
    expect(transform).toContain("matrix");
  });
});
```

- [ ] **Step 3: Run the test, confirm it fails**

```bash
npm run test:e2e -- tests/e2e/magnetic.spec.ts
```

Expected: 2 FAIL — "Element not found: getByTestId('magnetic-cursor-ring')".

- [ ] **Step 4: Commit failing test**

```bash
git add playwright.config.ts tests/e2e/magnetic.spec.ts
git commit -m "test: add failing tests for magnetic cursor presence + tracking"
```

---

## Task 2: Implement `MagneticCursor`

**Files:**
- Create: `components/MagneticCursor.tsx`
- Modify: `app/[locale]/layout.tsx`
- Modify: `app/globals.css`

- [ ] **Step 1: Create the component**

Create `components/MagneticCursor.tsx`:

```tsx
"use client";

import { useEffect } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

const RING_SIZE = 32;
const DOT_SIZE = 8;

export default function MagneticCursor() {
  const ringX = useMotionValue(-100);
  const ringY = useMotionValue(-100);
  const dotX = useMotionValue(-100);
  const dotY = useMotionValue(-100);

  const smoothRingX = useSpring(ringX, { stiffness: 150, damping: 15 });
  const smoothRingY = useSpring(ringY, { stiffness: 150, damping: 15 });

  const ringScale = useSpring(1, { stiffness: 200, damping: 20 });
  const dotOpacity = useSpring(1, { stiffness: 200, damping: 20 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (isTouch || reducedMotion) return;

    const onMove = (e: MouseEvent) => {
      ringX.set(e.clientX - RING_SIZE / 2);
      ringY.set(e.clientY - RING_SIZE / 2);
      dotX.set(e.clientX - DOT_SIZE / 2);
      dotY.set(e.clientY - DOT_SIZE / 2);
    };
    const onOver = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const interactive = t.closest('a, button, [role="button"], .magnetic');
      ringScale.set(interactive ? 2 : 1);
      dotOpacity.set(interactive ? 0 : 1);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseover", onOver);
    document.body.classList.add("has-magnetic-cursor");
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseover", onOver);
      document.body.classList.remove("has-magnetic-cursor");
    };
  }, [ringX, ringY, dotX, dotY, ringScale, dotOpacity]);

  return (
    <>
      <motion.div
        aria-hidden
        data-testid="magnetic-cursor-ring"
        style={{ x: smoothRingX, y: smoothRingY, scale: ringScale }}
        className="magnetic-cursor pointer-events-none fixed left-0 top-0 z-[9999] h-8 w-8 rounded-full border border-[#c4521a] mix-blend-difference"
      />
      <motion.div
        aria-hidden
        data-testid="magnetic-cursor-dot"
        style={{ x: dotX, y: dotY, opacity: dotOpacity }}
        className="magnetic-cursor pointer-events-none fixed left-0 top-0 z-[9999] h-2 w-2 rounded-full bg-[#c4521a]"
      />
    </>
  );
}
```

- [ ] **Step 2: Mount it in the locale layout**

Edit `app/[locale]/layout.tsx`. Add the import after the existing component imports and mount the cursor as the first child of `<body>`:

```tsx
import MagneticCursor from "@/components/MagneticCursor";
```

Then change the `<body>` block from:

```tsx
<body className="min-h-full flex flex-col bg-white text-[#1c0f08]">
  <NextIntlClientProvider messages={messages}>
```

to:

```tsx
<body className="min-h-full flex flex-col bg-white text-[#1c0f08]">
  <MagneticCursor />
  <NextIntlClientProvider messages={messages}>
```

- [ ] **Step 3: Add cursor visibility CSS**

Append to `app/globals.css`:

```css
/* ── Magnetic cursor visibility ── */
@media (hover: hover) and (pointer: fine) {
  body.has-magnetic-cursor,
  body.has-magnetic-cursor a,
  body.has-magnetic-cursor button {
    cursor: none;
  }
}

@media (hover: none), (pointer: coarse), (prefers-reduced-motion: reduce) {
  .magnetic-cursor { display: none !important; }
}
```

- [ ] **Step 4: Run the test, confirm it passes**

```bash
npm run test:e2e -- tests/e2e/magnetic.spec.ts
```

Expected: 2 PASS.

- [ ] **Step 5: Commit**

```bash
git add components/MagneticCursor.tsx app/\[locale\]/layout.tsx app/globals.css
git commit -m "feat: add MagneticCursor (point + spring ring), respects touch + reduced-motion"
```

---

## Task 3: Implement `MagneticButton`

**Files:**
- Create: `components/MagneticButton.tsx`
- Modify: `tests/e2e/magnetic.spec.ts`

- [ ] **Step 1: Add failing test for magnetic offset**

Append to `tests/e2e/magnetic.spec.ts`:

```ts
test.describe("magnetic button", () => {
  test("inner content translates toward mouse when within 80px", async ({ page }) => {
    await page.goto("/fr");

    const cta = page.locator('[data-testid="magnetic-hero-primary"]');
    await expect(cta).toBeVisible();

    const box = (await cta.boundingBox())!;
    // Move mouse just outside the right edge but within 80px radius
    await page.mouse.move(box.x + box.width + 30, box.y + box.height / 2);
    await page.waitForTimeout(400);

    const inner = cta.locator(":scope > div").first();
    const transform = await inner.evaluate(
      (el) => getComputedStyle(el).transform,
    );
    // Spring settled, expect a non-identity matrix with positive translateX
    expect(transform).toContain("matrix");
    const tx = Number(transform.split(",")[4]); // matrix(a, b, c, d, tx, ty)
    expect(tx).toBeGreaterThan(0);
    expect(tx).toBeLessThanOrEqual(12);
  });
});
```

- [ ] **Step 2: Run it, confirm it fails**

```bash
npm run test:e2e -- tests/e2e/magnetic.spec.ts -g "magnetic button"
```

Expected: FAIL — element `[data-testid="magnetic-hero-primary"]` not found.

- [ ] **Step 3: Create the component**

Create `components/MagneticButton.tsx`:

```tsx
"use client";

import { motion, useMotionValue, useSpring } from "framer-motion";
import { useRef, type ReactNode } from "react";

const RADIUS = 80;
const MAX_OFFSET = 12;

type Props = {
  children: ReactNode;
  className?: string;
  testId?: string;
};

export default function MagneticButton({ children, className = "", testId }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 200, damping: 18 });
  const sy = useSpring(y, { stiffness: 200, damping: 18 });

  const onMouseMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist === 0 || dist > RADIUS) {
      x.set(0); y.set(0);
      return;
    }
    const factor = (1 - dist / RADIUS) * MAX_OFFSET;
    x.set((dx / dist) * factor);
    y.set((dy / dist) * factor);
  };
  const onMouseLeave = () => { x.set(0); y.set(0); };

  return (
    <div
      ref={ref}
      data-testid={testId}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      className={`magnetic inline-block ${className}`}
    >
      <motion.div style={{ x: sx, y: sy }} className="inline-block">
        {children}
      </motion.div>
    </div>
  );
}
```

- [ ] **Step 4: Test will still fail until Task 4 wraps the Hero CTA. Commit the component.**

```bash
git add components/MagneticButton.tsx tests/e2e/magnetic.spec.ts
git commit -m "feat: add MagneticButton wrapper (radius 80px, max offset 12px)"
```

---

## Task 4: Integrate magnetic on CTAs

**Files:**
- Modify: `components/HeroSection.tsx`
- Modify: `components/ProductCard.tsx`
- Modify: `app/[locale]/page.tsx`

- [ ] **Step 1: Wrap Hero CTAs with `MagneticButton`**

Edit `components/HeroSection.tsx`. Add the import at the top with the other imports:

```tsx
import MagneticButton from "@/components/MagneticButton";
```

Replace the CTA block (the `<motion.div>` containing the two `<Link>` elements, lines 127-139 in the current file) with:

```tsx
<motion.div
  initial={{ opacity: 0, scale: 0.95 }}
  animate={{ opacity: 1, scale: 1 }}
  transition={{ duration: 0.6, delay: 1.5 }}
  className="flex flex-col sm:flex-row gap-4 justify-center items-center"
>
  <MagneticButton testId="magnetic-hero-primary">
    <Link href="/products" className="btn-gold inline-block px-10 py-4 rounded-full text-sm tracking-widest uppercase shadow-lg">
      {t("ctaPrimary")}
    </Link>
  </MagneticButton>
  <MagneticButton testId="magnetic-hero-secondary">
    <Link href="/#features" className="inline-block text-[#c4521a] text-sm tracking-widest uppercase border border-[#c4521a]/30 px-10 py-4 rounded-full hover:border-[#c4521a]/60 hover:bg-[#c4521a]/5 transition-all duration-300">
      {t("ctaSecondary")}
    </Link>
  </MagneticButton>
</motion.div>
```

- [ ] **Step 2: Wrap the homepage final CTA**

Edit `app/[locale]/page.tsx`. Add the import:

```tsx
import MagneticButton from "@/components/MagneticButton";
```

Replace the CTA `<Link>` block (currently lines 79-81) with:

```tsx
<MagneticButton testId="magnetic-cta-final">
  <Link href="/products" className="btn-gold inline-block px-12 py-4 rounded-full text-sm tracking-widest uppercase">
    {t("CTA.button")}
  </Link>
</MagneticButton>
```

- [ ] **Step 3: Wrap the ProductCard order button**

Edit `components/ProductCard.tsx`. Add the import:

```tsx
import MagneticButton from "@/components/MagneticButton";
```

Replace the order button block (currently lines 100-106) with:

```tsx
<MagneticButton>
  <motion.button
    onClick={handleOrder}
    whileTap={{ scale: 0.95 }}
    className="btn-gold px-5 py-2 rounded-full text-xs tracking-widest uppercase transition-all duration-300"
  >
    {t("orderShort")}
  </motion.button>
</MagneticButton>
```

- [ ] **Step 4: Run the magnetic test suite**

```bash
npm run test:e2e -- tests/e2e/magnetic.spec.ts
```

Expected: 3 PASS (cursor presence, ring follows mouse, button translates).

- [ ] **Step 5: Manual smoke test**

```bash
npm run dev
```

Open `http://localhost:3000/fr` in Chrome:
- OS cursor should be hidden, copper ring + dot should follow mouse
- Hover near (not on) the Hero "Découvrir" button — content should drift toward you
- Toggle System Preferences > Accessibilité > Reduce motion, reload — ring/dot/magnetism all disappear

Stop the dev server with Ctrl+C.

- [ ] **Step 6: Commit**

```bash
git add components/HeroSection.tsx app/\[locale\]/page.tsx components/ProductCard.tsx
git commit -m "feat: wire MagneticButton on Hero CTAs, final CTA, ProductCard order button"
```

---

## Task 5 — Lot 1 checkpoint: Vercel preview

- [ ] **Step 1: Push branch**

```bash
git push -u origin feat/immersive-homepage
```

- [ ] **Step 2: Wait for Vercel preview URL**

The Vercel GitHub integration will post a preview URL on the branch. Open it in Chrome on a real desktop and verify:
- Custom cursor visible, follows mouse smoothly
- Magnetic effect on Hero CTAs (both primary and secondary)
- Magnetic effect on the bottom CTA and on each ProductCard order button
- iPhone Safari (or DevTools mobile emulation): cursor invisible, OS finger-touch behavior unchanged, magnetic effect inactive
- macOS Safari with Reduce Motion ON: cursor invisible, focus rings visible on Tab navigation

**STOP** here. If anything looks off, report back before continuing to Lot 2.

---

## Task 6: Hero scroll-scrub video

**Files:**
- Modify: `components/HeroSection.tsx`
- Create: `tests/e2e/scroll-cine.spec.ts`

- [ ] **Step 1: Write failing test**

Create `tests/e2e/scroll-cine.spec.ts`:

```ts
import { test, expect } from "@playwright/test";

test("hero video currentTime advances with scroll on desktop", async ({ page }) => {
  await page.goto("/fr");
  await page.waitForLoadState("networkidle");

  const initialTime = await page.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement | null;
    return v ? v.currentTime : -1;
  });
  expect(initialTime).toBeLessThan(0.5);

  // Scroll halfway down the hero section
  await page.evaluate(() => window.scrollTo({ top: window.innerHeight * 0.5, behavior: "instant" }));
  await page.waitForTimeout(300);

  const scrolledTime = await page.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement | null;
    return v ? v.currentTime : -1;
  });
  expect(scrolledTime).toBeGreaterThan(initialTime + 1);
});
```

- [ ] **Step 2: Run it, confirm it fails**

```bash
npm run test:e2e -- tests/e2e/scroll-cine.spec.ts
```

Expected: FAIL — current hero video autoplays so `currentTime` may already be > 1, but does not respond to scroll.

- [ ] **Step 3: Replace Hero video logic with scroll-driven scrub**

Edit `components/HeroSection.tsx`. Replace the existing `useEffect` that controls `playbackRate` and the entire video JSX (the two `<video>` elements with their `onTimeUpdate` / `onEnded` handlers) with the scroll-driven version. The full new component reads as follows:

```tsx
"use client";

import { motion, useScroll, useTransform, useMotionValue } from "framer-motion";
import { useRef, useEffect } from "react";
import { Link } from "@/lib/navigation";
import { useTranslations } from "next-intl";
import MagneticButton from "@/components/MagneticButton";

const VIDEO_END_SECONDS = 8;

export default function HeroSection() {
  const ref = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoMobileRef = useRef<HTMLVideoElement>(null);
  const t = useTranslations("Hero");

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const videoTime = useTransform(scrollYProgress, [0, 0.5], [0, VIDEO_END_SECONDS]);

  const contentOpacity = useTransform(scrollYProgress, [0, 0.6], [1, 0]);

  // 3-layer parallax: background slowest, video reference (no transform), content fastest
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "-12%"]);
  const contentY = useTransform(scrollYProgress, [0, 1], ["0%", "-30%"]);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  function onMouseMove(e: React.MouseEvent) {
    mouseX.set(e.clientX / window.innerWidth);
    mouseY.set(e.clientY / window.innerHeight);
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    const desktop = window.matchMedia("(min-width: 768px) and (hover: hover) and (pointer: fine)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const desktopVideo = videoRef.current;
    const mobileVideo = videoMobileRef.current;

    if (desktop && !reducedMotion && desktopVideo) {
      // Scrub mode: pause the video, react to scroll
      desktopVideo.pause();
      desktopVideo.currentTime = 0;
      const unsub = videoTime.on("change", (val) => {
        if (Number.isFinite(val)) desktopVideo.currentTime = Math.max(0, Math.min(VIDEO_END_SECONDS, val));
      });
      return unsub;
    }
    // Mobile / reduced-motion: autoplay loop (existing behavior)
    if (desktopVideo) { desktopVideo.playbackRate = 0.6; desktopVideo.play().catch(() => {}); }
    if (mobileVideo) { mobileVideo.playbackRate = 0.4; mobileVideo.play().catch(() => {}); }
  }, [videoTime]);

  const words = [t("line1"), t("line2"), t("line3"), t("line4")];

  return (
    <section
      ref={ref}
      onMouseMove={onMouseMove}
      className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#fdf6ee]"
    >
      {/* ── PARALLAX LAYER 1: BACKGROUND ── */}
      <motion.div style={{ y: bgY }} className="absolute inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-b from-[#fdf6ee] via-transparent to-[#1c0f08]/20" />
      </motion.div>

      {/* ── PARALLAX LAYER 2: VIDEO ── */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <video
          ref={videoRef}
          src="/bg.mp4"
          muted
          playsInline
          className="hidden md:block absolute inset-0 w-full h-full"
          style={{ objectFit: "cover", objectPosition: "top center" }}
        />
        <video
          ref={videoMobileRef}
          src="/bg-mobile.mp4"
          autoPlay
          muted
          playsInline
          loop
          className="block md:hidden absolute inset-0 w-full h-full"
          style={{ objectFit: "cover", objectPosition: "50% top" }}
        />
      </div>

      {/* Ligne cuivrée en haut */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#c4521a]/40 to-transparent" />

      {/* ── PARALLAX LAYER 3: CONTENT (fastest) ── */}
      <motion.div
        style={{ opacity: contentOpacity, y: contentY }}
        className="relative z-10 text-center px-4 max-w-5xl mx-auto"
      >
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
          className="text-[#c4521a] text-sm tracking-[0.35em] uppercase mb-8 flex items-center justify-center gap-4"
        >
          <span className="inline-block w-12 h-px bg-gradient-to-r from-transparent to-[#c4521a]/60" />
          {t("badge")}
          <span className="inline-block w-12 h-px bg-gradient-to-l from-transparent to-[#c4521a]/60" />
        </motion.p>

        <div className="font-[family-name:var(--font-playfair)] text-4xl sm:text-6xl md:text-8xl font-bold leading-none mb-8 tracking-tight">
          {words.map((word, i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0, y: 60, filter: "blur(10px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.9, delay: 0.5 + i * 0.15, ease: [0.25, 0.46, 0.45, 0.94] }}
              className={`inline-block mr-[0.3em] drop-shadow-sm ${i % 2 === 0 ? "text-[#1c0f08]" : "shimmer"}`}
            >
              {word}
            </motion.span>
          ))}
        </div>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 1.2 }}
          className="text-[#c8a882] text-base sm:text-lg max-w-lg mx-auto mb-8 sm:mb-12 leading-relaxed px-2"
        >
          {t("subtitle")}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 1.5 }}
          className="flex flex-col sm:flex-row gap-4 justify-center items-center"
        >
          <MagneticButton testId="magnetic-hero-primary">
            <Link href="/products" className="btn-gold inline-block px-10 py-4 rounded-full text-sm tracking-widest uppercase shadow-lg">
              {t("ctaPrimary")}
            </Link>
          </MagneticButton>
          <MagneticButton testId="magnetic-hero-secondary">
            <Link href="/#features" className="inline-block text-[#c4521a] text-sm tracking-widest uppercase border border-[#c4521a]/30 px-10 py-4 rounded-full hover:border-[#c4521a]/60 hover:bg-[#c4521a]/5 transition-all duration-300">
              {t("ctaSecondary")}
            </Link>
          </MagneticButton>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 1.8 }}
          className="mt-10 sm:mt-20 grid grid-cols-3 gap-4 sm:gap-8 max-w-lg mx-auto"
        >
          {[
            { value: t("stat1Value"), label: t("stat1Label") },
            { value: t("stat2Value"), label: t("stat2Label") },
            { value: t("stat3Value"), label: t("stat3Label") },
          ].map(({ value, label }) => (
            <div key={label} className="text-center">
              <p className="shimmer font-[family-name:var(--font-playfair)] text-xl sm:text-2xl font-bold">{value}</p>
              <p className="text-[#9a7255] text-[10px] sm:text-xs mt-1 tracking-wide">{label}</p>
            </div>
          ))}
        </motion.div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.3, duration: 1 }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-10"
      >
        <motion.div
          animate={{ y: [0, 8, 0] }}
          transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
          className="w-px h-10 bg-gradient-to-b from-[#c4521a]/60 to-transparent"
        />
      </motion.div>
    </section>
  );
}
```

- [ ] **Step 4: Run the test, confirm it passes**

```bash
npm run test:e2e -- tests/e2e/scroll-cine.spec.ts
```

Expected: PASS — `currentTime` jumps from ~0 to >1 after scroll.

- [ ] **Step 5: Manual smoke test**

```bash
npm run dev
```

Open `http://localhost:3000/fr`, scroll slowly through the hero. Video should scrub forward as you scroll, freeze at second 8 once past 50% scroll. Background should drift slower than content. Stop server.

- [ ] **Step 6: Commit**

```bash
git add components/HeroSection.tsx tests/e2e/scroll-cine.spec.ts
git commit -m "feat: hero video scrubs on scroll on desktop, 3-layer parallax"
```

---

## Task 7: Refined `AnimatedSection` reveals

**Files:**
- Modify: `components/AnimatedSection.tsx`
- Modify: `app/[locale]/page.tsx`

- [ ] **Step 1: Extend AnimatedSection with refined reveal props**

Replace the entire content of `components/AnimatedSection.tsx`:

```tsx
"use client";

import { motion, useInView } from "framer-motion";
import { useRef, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  className?: string;
  delay?: number;
  direction?: "up" | "left" | "right" | "none";
  /** Vertical translation distance in pixels (default 50). */
  distance?: number;
  /** Initial blur in pixels (default 4). */
  blur?: number;
  /** Reveal duration in seconds (default 0.8). */
  duration?: number;
};

const EASE = [0.25, 0.46, 0.45, 0.94] as const;

export default function AnimatedSection({
  children,
  className = "",
  delay = 0,
  direction = "up",
  distance = 50,
  blur = 4,
  duration = 0.8,
}: Props) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });

  const initial =
    direction === "up"   ? { opacity: 0, y: distance, filter: `blur(${blur}px)` } :
    direction === "left" ? { opacity: 0, x: -distance, filter: `blur(${blur}px)` } :
    direction === "right"? { opacity: 0, x: distance, filter: `blur(${blur}px)` } :
                           { opacity: 0 };

  const animate = isInView
    ? { opacity: 1, y: 0, x: 0, filter: "blur(0px)" }
    : initial;

  return (
    <motion.div
      ref={ref}
      initial={initial}
      animate={animate}
      transition={{ duration, delay, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
```

- [ ] **Step 2: Tighten the homepage reveal cadence**

Edit `app/[locale]/page.tsx`. The Features section currently uses `delay={i * 0.1}` and the default `distance` (50px) and `blur` (4px). Update its features map block (around line 33-44) to use the refined timings:

```tsx
{features.map((f, i) => (
  <AnimatedSection key={i} delay={i * 0.08} distance={40} blur={12} duration={0.7}>
    <div className="card-luxury rounded-2xl p-6 h-full group hover:bg-white transition-all duration-300">
      <div className="text-3xl mb-4 group-hover:scale-110 transition-transform duration-300 inline-block">
        {f.icon}
      </div>
      <h3 className="font-[family-name:var(--font-playfair)] text-lg font-bold text-[#1c0f08] mb-2">{f.title}</h3>
      <p className="text-[#7a5c45] text-sm leading-relaxed">{f.desc}</p>
    </div>
  </AnimatedSection>
))}
```

- [ ] **Step 3: Manual smoke test**

```bash
npm run dev
```

Open `http://localhost:3000/fr`, scroll past Features. The 4 feature cards should reveal in quick stagger (80 ms each) with a stronger blur-to-clear transition. Stop server.

- [ ] **Step 4: Commit**

```bash
git add components/AnimatedSection.tsx app/\[locale\]/page.tsx
git commit -m "feat: refine AnimatedSection reveal (configurable distance/blur/duration)"
```

---

## Task 8 — Lot 2 checkpoint: Vercel preview

- [ ] **Step 1: Push branch**

```bash
git push
```

- [ ] **Step 2: Verify on preview URL**

Open the preview URL on desktop:
- Hero video scrubs with scroll, freezes at ~50%
- Parallax: background drifts slower than text content as you scroll
- Features cards reveal in quick stagger with blur-to-clear

iOS Safari preview check:
- Hero video autoplays loop (no scrub attempt — would have broken)
- Touch scroll smooth, no jank

**STOP** here. Validate before Lot 3.

---

## Task 9: `Product3DCapsule` component

**Files:**
- Modify: `lib/products.ts`
- Create: `components/Product3DCapsule.tsx`
- Create: `tests/e2e/product-3d.spec.ts`

- [ ] **Step 1: Add `accentColor` to each product**

Edit `lib/products.ts`. Add `accentColor: string` to the `Product` type:

```ts
export type Product = {
  id: string;
  slug: string;
  name: string;
  description: string;
  longDescription: string;
  price: number;
  originalPrice: number;
  currency: string;
  image: string;
  images: string[];
  features: string[];
  specs: { label: string; value: string }[];
  accentColor: string;
};
```

Add the `accentColor` field to each product:
- soprano: `accentColor: "#c4521a"` (copper)
- tenor: `accentColor: "#8a3510"` (bronze)
- platinium: `accentColor: "#9ca3af"` (silver)

- [ ] **Step 2: Write failing test for capsule mount on hover**

Create `tests/e2e/product-3d.spec.ts`:

```ts
import { test, expect } from "@playwright/test";

test("3D capsule canvas mounts when hovering a product card on desktop", async ({ page }) => {
  await page.goto("/fr");
  await page.waitForLoadState("networkidle");

  // Scroll the products grid into view so IntersectionObserver triggers preload
  const firstCard = page.locator('[data-testid="product-card"]').first();
  await firstCard.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);

  // Hover the card image area
  await firstCard.hover();
  await page.waitForTimeout(800); // allow dynamic import + crossfade

  await expect(firstCard.locator("canvas")).toBeVisible();
});
```

- [ ] **Step 3: Run test, confirm it fails**

```bash
npm run test:e2e -- tests/e2e/product-3d.spec.ts
```

Expected: FAIL — no `[data-testid="product-card"]` and no `<canvas>` inside.

- [ ] **Step 4: Create the capsule component**

Create `components/Product3DCapsule.tsx`:

```tsx
"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";

function Capsule({ color, hovered }: { color: string; hovered: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const target = hovered ? 1.2 : 0.3;
    ref.current.rotation.y += target * delta;
  });
  return (
    <mesh ref={ref} rotation={[Math.PI / 8, 0, 0]}>
      <capsuleGeometry args={[0.4, 1.2, 8, 16]} />
      <meshStandardMaterial color={color} metalness={0.8} roughness={0.3} />
    </mesh>
  );
}

export default function Product3DCapsule({ color, hovered }: { color: string; hovered: boolean }) {
  return (
    <Canvas
      aria-hidden
      camera={{ position: [0, 0, 3], fov: 50 }}
      style={{ pointerEvents: "none" }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: "low-power" }}
    >
      <ambientLight intensity={0.4} />
      <pointLight position={[2, 2, 2]} color="#c4521a" intensity={2} />
      <Capsule color={color} hovered={hovered} />
      {hovered && <Sparkles count={8} scale={2} size={2} speed={0.5} color="#ffffff" />}
    </Canvas>
  );
}
```

- [ ] **Step 5: Verify it builds**

```bash
npm run build
```

Expected: build succeeds. Three.js code shows up in the chunk graph but not in the initial bundle (we're not yet importing it from any rendered file — that lands in Task 10).

- [ ] **Step 6: Commit**

```bash
git add lib/products.ts components/Product3DCapsule.tsx tests/e2e/product-3d.spec.ts
git commit -m "feat: add Product3DCapsule scene + accentColor on products"
```

---

## Task 10: Wire capsule into `ProductCard` with crossfade

**Files:**
- Modify: `components/ProductCard.tsx`

- [ ] **Step 1: Replace ProductCard with the dynamic-import version**

Replace the entire content of `components/ProductCard.tsx`:

```tsx
"use client";

import { Link, useRouter } from "@/lib/navigation";
import Image from "next/image";
import dynamic from "next/dynamic";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Product } from "@/lib/products";
import { useCart } from "@/context/CartContext";
import MagneticButton from "@/components/MagneticButton";

const Product3DCapsule = dynamic(() => import("@/components/Product3DCapsule"), { ssr: false });

export default function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { addItem } = useCart();
  const router = useRouter();
  const t = useTranslations("ProductDetail");
  const ref = useRef<HTMLDivElement>(null);
  const [enabled3D, setEnabled3D] = useState(false);
  const [hovered, setHovered] = useState(false);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [8, -8]), { stiffness: 300, damping: 30 });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-8, 8]), { stiffness: 300, damping: 30 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const desktop = window.matchMedia("(min-width: 768px) and (hover: hover) and (pointer: fine)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hasWebGL = !!window.WebGLRenderingContext;
    if (!desktop || reducedMotion || !hasWebGL) return;

    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setEnabled3D(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  }

  function handleMouseLeave() {
    mouseX.set(0);
    mouseY.set(0);
    setHovered(false);
  }
  function handleMouseEnter() { setHovered(true); }

  function handleOrder() {
    addItem(product);
    router.push("/cart");
  }

  const discount = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 60 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.7, delay: index * 0.15, ease: [0.25, 0.46, 0.45, 0.94] }}
      style={{ perspective: 1000 }}
    >
      <motion.div
        ref={ref}
        data-testid="product-card"
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="card-luxury rounded-2xl overflow-hidden group cursor-pointer"
      >
        {/* Image / 3D area */}
        <Link href={`/products/${product.slug}`}>
          <div className="relative h-64 overflow-hidden bg-[#f0e4d4]">
            <Image
              src={product.image}
              alt={product.name}
              fill
              className={`object-cover transition-opacity duration-300 group-hover:scale-110 ${enabled3D && hovered ? "opacity-0" : "opacity-100"}`}
            />
            {enabled3D && (
              <div
                aria-hidden
                className={`absolute inset-0 transition-opacity duration-300 ${hovered ? "opacity-100" : "opacity-0"}`}
              >
                <Product3DCapsule color={product.accentColor} hovered={hovered} />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#ffffff] via-transparent to-transparent opacity-60 pointer-events-none" />
            {discount > 0 && (
              <div className="absolute top-4 right-4 bg-[#c4521a] text-[#fdf6ee] text-xs font-bold px-2 py-1 rounded-full">
                -{discount}%
              </div>
            )}
            <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
              style={{ background: "linear-gradient(135deg, rgba(200,169,110,0.08) 0%, transparent 60%)" }} />
          </div>
        </Link>

        {/* Content */}
        <div className="p-6" style={{ transform: "translateZ(20px)" }}>
          <Link href={`/products/${product.slug}`}>
            <h3 className="font-[family-name:var(--font-playfair)] text-xl font-bold text-[#2c1a0e] mb-2 group-hover:text-[#c4521a] transition-colors duration-300">
              {product.name}
            </h3>
          </Link>

          <p className="text-[#9a7255] text-sm mb-5 line-clamp-2 leading-relaxed">{product.description}</p>

          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-2">
              <span className="shimmer font-[family-name:var(--font-playfair)] text-2xl font-bold">₪{product.price}</span>
              {product.originalPrice > product.price && (
                <span className="text-[#9a7255] text-sm line-through">₪{product.originalPrice}</span>
              )}
            </div>

            <MagneticButton>
              <motion.button
                onClick={handleOrder}
                whileTap={{ scale: 0.95 }}
                className="btn-gold px-5 py-2 rounded-full text-xs tracking-widest uppercase transition-all duration-300"
              >
                {t("orderShort")}
              </motion.button>
            </MagneticButton>
          </div>
        </div>

        <div className="h-[2px] bg-gradient-to-r from-transparent via-[#c4521a] to-transparent scale-x-0 group-hover:scale-x-100 transition-transform duration-500 origin-center" />
      </motion.div>
    </motion.div>
  );
}
```

- [ ] **Step 2: Run the 3D test**

```bash
npm run test:e2e -- tests/e2e/product-3d.spec.ts
```

Expected: PASS — `<canvas>` becomes visible after hover.

- [ ] **Step 3: Manual smoke test**

```bash
npm run dev
```

Open `http://localhost:3000/fr` on desktop Chrome. Scroll to the Products section. Hover each card — image should fade out, 3D capsule should rotate. Touch device (DevTools → mobile emulation): no canvas should appear, hover state inert. Reduced-motion ON: no canvas. Stop server.

- [ ] **Step 4: Commit**

```bash
git add components/ProductCard.tsx
git commit -m "feat: ProductCard crossfades to 3D capsule on hover (desktop only, IO-gated)"
```

---

## Task 11: Performance + accessibility test runners

**Files:**
- Create: `scripts/test-perf.mjs`
- Create: `tests/e2e/a11y.spec.ts`

- [ ] **Step 1: Write the Lighthouse runner**

Create `scripts/test-perf.mjs`:

```js
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const PORT = 3000;
const URL = `http://localhost:${PORT}/fr`;
const PERF_FLOOR = 90;
const A11Y_FLOOR = 95;

async function waitForServer(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url, { method: "HEAD" });
      if (r.ok) return;
    } catch {}
    await sleep(500);
  }
  throw new Error(`Server did not become ready at ${url}`);
}

async function main() {
  console.log("Building production bundle…");
  await new Promise((resolve, reject) => {
    const p = spawn("npm", ["run", "build"], { stdio: "inherit" });
    p.on("exit", (c) => (c === 0 ? resolve() : reject(new Error(`build exit ${c}`))));
  });

  console.log("Starting production server…");
  const server = spawn("npm", ["run", "start", "--", "-p", String(PORT)], { stdio: "inherit" });

  try {
    await waitForServer(URL);

    const lighthouse = (await import("lighthouse")).default;
    const chromeLauncher = await import("chrome-launcher");
    const chrome = await chromeLauncher.launch({ chromeFlags: ["--headless=new"] });

    const result = await lighthouse(URL, {
      port: chrome.port,
      onlyCategories: ["performance", "accessibility"],
      formFactor: "desktop",
      screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
    });

    await chrome.kill();

    const perf = Math.round((result.lhr.categories.performance.score ?? 0) * 100);
    const a11y = Math.round((result.lhr.categories.accessibility.score ?? 0) * 100);

    console.log(`Performance: ${perf}/100 (floor ${PERF_FLOOR})`);
    console.log(`Accessibility: ${a11y}/100 (floor ${A11Y_FLOOR})`);

    if (perf < PERF_FLOOR || a11y < A11Y_FLOOR) {
      process.exitCode = 1;
    }
  } finally {
    server.kill("SIGTERM");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
```

- [ ] **Step 2: Add chrome-launcher to dev deps**

```bash
npm install -D chrome-launcher
git add package.json package-lock.json
```

- [ ] **Step 3: Write the axe a11y test**

Create `tests/e2e/a11y.spec.ts`:

```ts
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("homepage has no critical a11y violations", async ({ page }) => {
  await page.goto("/fr");
  await page.waitForLoadState("networkidle");

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const critical = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(critical, JSON.stringify(critical, null, 2)).toEqual([]);
});
```

- [ ] **Step 4: Run both**

```bash
npm run test:a11y
npm run test:perf
```

Expected:
- a11y: PASS (zero critical/serious violations)
- perf: prints scores; both ≥ floors

If perf fails: investigate via `result.lhr` (the runner can be modified to dump full report). Common culprits: video preload, unoptimized images. Most likely cause to investigate first: hero video file size. Document findings before fixing.

- [ ] **Step 5: Commit**

```bash
git add scripts/test-perf.mjs tests/e2e/a11y.spec.ts package.json package-lock.json
git commit -m "test: add Lighthouse perf runner + axe-core a11y scan"
```

---

## Task 12 — Lot 3 + final checkpoint

- [ ] **Step 1: Push branch**

```bash
git push
```

- [ ] **Step 2: Vercel preview validation**

Open the preview URL. Run through this checklist:

| Check | Expected |
|---|---|
| Desktop Chrome — magnetic cursor visible | Yes |
| Desktop Chrome — hero scrubs on scroll | Yes |
| Desktop Chrome — hover product card → 3D capsule rotates | Yes |
| iOS Safari — no custom cursor, video autoplays loop | Yes |
| iOS Safari — hover/tap product card → image stays static | Yes |
| Reduced motion ON — cursor invisible, no scrub, no 3D | Yes |
| Tab through page — focus rings visible in copper | Yes |
| Click through to /products → /cart → checkout → Hyp page renders | Yes |

- [ ] **Step 3: Run perf + a11y on the preview URL locally**

Replace `URL` constant in `scripts/test-perf.mjs` temporarily (or pass via env) with the preview URL. Run:

```bash
PREVIEW_URL=https://feat-immersive-homepage-shabespresso-2026.vercel.app/fr npm run test:perf
```

(If you want, parameterize the runner to accept `process.env.PREVIEW_URL` — but for v1, edit the constant.)

Expected: perf ≥ 90, a11y ≥ 95 on the preview URL.

- [ ] **Step 4: Hyp non-regression — real test purchase**

On the preview, complete one full purchase with a real Hyp test card (the cheapest product). Confirm:
- Hyp pay page renders in the browser
- Successful payment lands on `/success`
- Tax invoice email is delivered (Yeshinvoice)

This is a critical gate. If Hyp tunnel breaks at any point, `git revert HEAD` on the offending lot's last commit and investigate before continuing.

- [ ] **Step 5: Open PR → review → merge to `main`**

```bash
gh pr create --base main --head feat/immersive-homepage \
  --title "Immersive homepage: magnetic cursor, scroll cinematic, 3D capsule" \
  --body "$(cat <<'EOF'
## Summary
- Magnetic cursor + magnetic CTAs (Hero + final + ProductCard order)
- Hero video scrubs with scroll on desktop, 3-layer parallax
- 3D capsule rotates on product hover (dynamic-imported, IO-gated)
- Lighthouse perf ≥ 90, a11y ≥ 95
- No impact on Hyp checkout funnel

## Test plan
- [x] Desktop Chrome: magnetic cursor + scroll-scrub + 3D hover
- [x] iOS Safari: graceful degrade (autoplay loop, no cursor, no 3D)
- [x] Reduced motion: full static experience
- [x] Tab navigation: focus rings visible
- [x] Hyp tunnel: 1 real test purchase passed end-to-end
- [x] `npm run test:e2e` all green
- [x] `npm run test:a11y` zero violations
- [x] `npm run test:perf` ≥ 90/95

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

After merging to `main`, Vercel auto-deploys to production.

---

## Self-Review

This section is for the engineer executing the plan to confirm coverage before marking complete.

**Spec coverage:**
- ✅ MagneticCursor + MagneticButton (Tasks 2, 3, 4)
- ✅ Mounted in root layout (Task 2 step 2)
- ✅ Magnetic on Hero CTAs, final CTA, ProductCard order (Task 4)
- ✅ Hero video scrub on desktop only (Task 6)
- ✅ 3-layer parallax (Task 6)
- ✅ AnimatedSection refined props applied to Features (Task 7)
- ✅ Product3DCapsule with primitive geometry, accent color per product (Tasks 9, 10)
- ✅ Dynamic import + IntersectionObserver gating (Task 10)
- ✅ Crossfade image ↔ canvas (Task 10)
- ✅ Reduced motion + touch fallbacks (every component)
- ✅ scripts/test-perf.mjs (Task 11)
- ✅ scripts/test-a11y.mjs equivalent → tests/e2e/a11y.spec.ts (Task 11)
- ✅ Hyp tunnel non-regression (Task 12 step 4)

**Out-of-scope reminders:** Navbar, Footer, /products, /cart, /success, Hyp integration code, sound design, typography refonte. None are touched by this plan.
