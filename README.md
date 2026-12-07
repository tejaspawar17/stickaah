# Stickaah

Turn any 2D artwork or photo into a die-cut sticker with real-feeling finishes, tilt it under cursor lighting, and sticker-bomb 3D objects. A design-sprint portfolio project by Tejas Pawar.

## What it does

1. **Upload** art or a photo. The background is removed on your device.
2. **Cut** a die-cut outline with a white border.
3. **Finish** it: glossy, matte, holo foil, glitter, chrome, vintage paper, crumpled vinyl, stamp or fabric patch.
4. **Bomb** a 3D object: soda can, lemon, traffic cone or floppy disk.
5. **Export** a print-ready sticker (PNG, PDF, SVG cut line) or a 3D model (GLB).

## Stack

Next.js, React, TypeScript, Tailwind CSS, Radix UI primitives (shadcn-style components), Motion, three.js with React Three Fiber, Zustand. Hosted free on Vercel.

## Run it locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000. The style guide lives at `/style-guide`, and all design tokens are in `src/app/globals.css`.
