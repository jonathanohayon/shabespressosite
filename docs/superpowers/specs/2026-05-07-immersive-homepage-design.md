# Homepage immersive — design spec

**Date :** 2026-05-07
**Scope :** Homepage uniquement (`app/[locale]/page.tsx` et composants associés)
**Approche retenue :** A — Couches additives (avec scroll cinématique light)

## Objectif

Renforcer la perception **premium** du site Shabespresso en ajoutant trois couches sensorielles à la homepage existante, sans toucher au tunnel d'achat ni à l'intégration Hyp.

## Contraintes

- Ne pas modifier la structure des sections actuelles (Hero → Features → Products → CTA)
- Ne pas toucher au tunnel `/products` → `/cart` → checkout Hyp
- Mobile/tactile : dégrade gracieusement vers l'expérience actuelle
- `prefers-reduced-motion: reduce` : dégrade vers une expérience statique
- Bundle initial inchangé (three.js en chunk séparé)

## Architecture

### Fichiers nouveaux

| Fichier | Rôle |
|---|---|
| `components/MagneticCursor.tsx` | Curseur custom global (point + anneau spring), monté dans le layout racine. Désactivé sur `(pointer: coarse)` et reduced-motion. |
| `components/MagneticButton.tsx` | Wrapper qui ajoute attraction de la souris (~80px, max 12px de déport) sur n'importe quel CTA. Hit-zone clavier inchangée. |
| `components/Product3DCapsule.tsx` | Scène react-three-fiber (capsule rotative + sprites de vapeur), chargée via `next/dynamic({ ssr: false })`, montée seulement quand la section Products entre dans le viewport. |
| `scripts/test-perf.mjs` | Lighthouse CI local sur la home, fail si LCP > 2.5s ou TBT > 200ms. |
| `scripts/test-a11y.mjs` | axe-core via Playwright headless, fail sur violations critiques. |

### Fichiers modifiés

| Fichier | Modification |
|---|---|
| `components/HeroSection.tsx` | Vidéo bg : `autoplay loop` → **scrub-on-scroll** (desktop seulement). 3 strates parallaxes (fond/vidéo/contenu). Mobile garde l'autoplay. |
| `components/ProductCard.tsx` | Crossfade image statique ↔ `<Product3DCapsule>` au hover desktop. Mobile/touch : image inchangée. |
| `components/AnimatedSection.tsx` | Props pour reveal affiné : stagger 80ms, blur 12px → 0, y 40px → 0, easing `[0.25, 0.46, 0.45, 0.94]`. |
| `app/[locale]/layout.tsx` | Monte `<MagneticCursor>` au niveau racine. |
| `app/globals.css` | Variables CSS pour le curseur, media query `prefers-reduced-motion`. |
| `package.json` | Deps : `three`, `@react-three/fiber`, `@react-three/drei`. DevDeps : `@axe-core/playwright`, `playwright`, `lighthouse`. Scripts : `test:perf`, `test:a11y`. |

## Détails par couche

### Couche 1 — Curseur magnétique

**Techno :** Framer Motion seul (déjà installé), aucune nouvelle dépendance.

**Implémentation :**
- 2 éléments DOM en `position: fixed` :
  - Point 8×8px qui suit la souris instantanément (via `useMotionValue`)
  - Anneau 32×32px qui suit avec spring (`stiffness: 150, damping: 15`)
- Détection auto des éléments interactifs (`a`, `button`, `[role=button]`, `.magnetic`) :
  - Anneau s'expand à 64px
  - Point disparaît
- `MagneticButton` : déplace son contenu vers la souris quand elle entre dans un rayon de 80px, max 12px de déport, easing spring. Hit-zone DOM inchangée.

**Cibles magnétiques :**
- Hero CTA primaire (`Hero.ctaPrimary`)
- Hero CTA secondaire (`Hero.ctaSecondary`)
- CTA final de la home (`CTA.button`)
- Bouton "commander" sur chaque ProductCard (`btn-gold` avec libellé `ProductDetail.orderShort`)

**Désactivation :**
- `(pointer: coarse)` → curseur invisible, magnétisme inactif
- `prefers-reduced-motion: reduce` → curseur invisible, magnétisme inactif

### Couche 2 — Scroll cinématique light

**Hero (desktop) :**
- Vidéo bg passe en mode scrub : `useScroll` de framer-motion mappe `scrollYProgress` [0 → 0.5] sur `video.currentTime` [0 → 8s] (le cap existant). Au-delà de 50% scroll, frame figée.
- 3 strates parallaxes :
  - Fond (gradient + bruit) : vitesse 0.3
  - Vidéo : vitesse 1.0 (référence)
  - Contenu (texte + CTAs) : vitesse 1.5

**Hero (mobile / iOS) :**
- Garde le comportement actuel : `autoplay muted loop`. Le scrub vidéo casse sur iOS Safari (frame seek douloureux), donc on ne tente pas.
- Détection : `window.matchMedia("(min-width: 768px) and (hover: hover) and (pointer: fine)").matches`. Cette combinaison écarte mobile + tablette + iOS Safari (qui n'a pas `hover: hover`) sans UA sniffing.

**Features & Products :**
- Le composant `<AnimatedSection>` existant reçoit des props pour des reveals affinés :
  - Stagger : 80ms (au lieu du delay 100ms actuel)
  - Translation Y : 40px → 0
  - Blur : 12px → 0
  - Opacity : 0 → 1
  - Easing : `[0.25, 0.46, 0.45, 0.94]`

### Couche 3 — Capsule 3D au hover produit

**Techno :**
- `react-three-fiber` (renderer React pour three.js)
- `@react-three/drei` (helper `Sparkles` pour la vapeur)
- Chargement via `next/dynamic({ ssr: false })` → chunk séparé, ~150 kb gzip

**Modèle :**
- Géométrie primitive Three.js : cylindre 4cm hauteur 2cm diamètre + 2 hémisphères aux extrémités
- Pas d'asset GLTF à fournir
- Matériau PBR (`MeshStandardMaterial`) coloré par produit :
  - Soprano → cuivre `#c4521a`
  - Tenor → bronze `#8a3510`
  - Platinium → argent `#9ca3af`
- `metalness: 0.8`, `roughness: 0.3`

**Scène :**
- 1 ambient light intensité 0.4
- 1 point light coloré (cuivre `#c4521a`) en haut-droit
- Camera fixe, perspective 50°

**Animations :**
- Idle : rotation Y constante 0.3 rad/s
- Hover : rotation Y accélère à 1.2 rad/s
- Vapeur : 8 sprites blancs (`Sparkles` de drei), opacity fade upward (0 → 1 → 0 sur 2s, loop)

**Coexistence avec le tilt 3D existant :**
- `ProductCard` a déjà un effet de tilt mouse-driven (`rotateX/rotateY` sur la carte entière). On le **conserve** : la carte continue de s'incliner avec la souris.
- La capsule 3D vit **dans la zone image uniquement** (par-dessus l'image, qui fade out). Elle bouge avec la carte qui s'incline (cohérence visuelle), et a sa propre rotation Y interne.

**Loader :**
1. `ProductCard` utilise `IntersectionObserver` pour pré-charger le chunk three.js dès qu'il entre dans le viewport (rootMargin 200px)
2. Au hover : crossfade image statique → canvas 3D (300ms ease-out)
3. Au mouseleave : crossfade retour image statique
4. Touch / pas de WebGL (`!window.WebGLRenderingContext`) : reste sur l'image, le chunk three.js n'est jamais chargé

## Performance

| Métrique | Cible | Stratégie |
|---|---|---|
| LCP | < 2.5s | Hero video préchargée, three.js exclu du bundle initial |
| TBT | < 200ms | three.js chargé seulement à l'entrée viewport de Products |
| INP | < 200ms | Curseur via `transform` GPU, pas de layout thrashing |
| CLS | 0 | Canvas 3D dimensionné par CSS avant montage |
| Bundle initial | +0 kb | three.js dans un chunk séparé, dynamic import |

**Garde-fous runtime :**
- Si `performance.now()` montre > 16ms par frame WebGL → dégrade vers 30fps
- Si toujours > 33ms → coupe la scène 3D, retombe sur l'image statique

## Accessibilité

**`prefers-reduced-motion: reduce`** — respecté partout :
- Curseur custom désactivé (curseur OS reprend la main)
- Magnétisme bouton désactivé
- Vidéo hero passe en image figée (poster du frame 8s)
- Capsule 3D désactivée, image statique conservée
- Reveals scroll passent en simple opacity 0 → 1, sans translation ni blur

**Sémantique :**
- Canvas 3D porte `aria-hidden="true"` + une `<img>` fallback dans le DOM (lisible par lecteurs d'écran)
- `MagneticButton` reste un `<button>` ou `<a>` natif (pas de div + role) — focus, keyboard, ARIA inchangés
- Curseur custom n'altère jamais le focus ring CSS
- Tab order intact, `:focus-visible` stylé en cuivre `#c4521a`

**Cibles automatiques :**
- Lighthouse a11y ≥ 95
- axe-core : zéro violation critique

## Testing

**Manuel (golden path), 3 devices :**
- **Desktop Chrome** (souris) : curseur magnétique actif, scroll-scrub vidéo fluide, capsule 3D au hover
- **iOS Safari** (touch) : curseur invisible, vidéo autoplay loop, capsule 3D désactivée → zéro erreur console
- **macOS Safari + reduced-motion ON** : tout en version statique, focus rings cuivre visibles

**Automatique :**
- `npm run test:perf` → Lighthouse CI local sur `/`
- `npm run test:a11y` → axe-core via Playwright headless
- `next build` doit passer (CI Vercel existante)

**Non-régression Hyp (critique) :**
- Hero CTA → `/products` OK
- Add to cart → checkout → page Hyp s'ouvre normalement
- 1 commande de test avec carte Hyp réelle après chaque lot

## Rollout

**Branche :** `feat/immersive-homepage`

**3 lots indépendants, mergeables un par un :**

| Lot | Contenu | Risque |
|---|---|---|
| 1 | `MagneticCursor` + `MagneticButton`, intégration Hero & CTA final | Faible |
| 2 | Scroll cinématique : vidéo scrubée + parallaxe + reveals affinés | Moyen |
| 3 | `Product3DCapsule` + intégration ProductCard hover, scripts de test | Moyen-haut (bundle, perf) |

Chaque lot ouvre une PR vers `main`, génère une preview Vercel, validation visuelle + perf, puis merge. Pas de feature flag — chaque lot est progressivement enhancing, dégrade gracieusement. Si un lot casse, `git revert` sur le commit.

## Critères de succès

- Le site "se sent" plus premium en navigation desktop (validation subjective)
- Lighthouse Performance ≥ 90 sur la home
- Lighthouse A11y ≥ 95
- axe-core : zéro violation critique
- Aucune régression sur le tunnel Hyp (1 commande de test passée par lot)

## Hors scope

- Refonte de la Navbar / Footer
- Page `/products`, `/products/[id]`, `/cart`, `/success`
- Modification de l'intégration Hyp
- Ajout d'audio / sound design (écarté lors du brainstorming)
- Refonte typographique ou palette
