# The Dining Room: Three.js scene

A furnished dining and living room built with **Three.js**. Every piece of furniture is a ready-made
**glTF model from [Poly Haven](https://polyhaven.com)** (CC0 licence).

| Day | Evening |
|---|---|
| ![day](screenshot-day.jpg) | ![evening](screenshot-evening.jpg) |

## Run it

```bash
npm install
npm run dev        # open the URL Vite prints (http://localhost:5173)
```

`npm run build` creates a static production build in `dist/`.

> The models are loaded over HTTP, so open the project through Vite (or any static server), not by
> double-clicking `index.html`.

## What is in the scene

* **Dining area:** a round wooden table with **4 dining chairs** around it, a pendant lamp, a vase,
  brass candleholders, a round rug, a china cabinet, and a console table with an ornate mirror on a
  sage-green accent wall.
* **Lounge area:** sofa with throw pillows, coffee table, mid-century lounge chair, side table,
  plants and a framed picture.
* **Room shell:** herringbone parquet floor and plaster walls (Poly Haven PBR textures), baseboards,
  and a window with a frame and glass.
* **Lighting:** HDRI environment for reflections, sunlight through the window with soft shadows,
  a warm pendant light over the table, and flickering candle light. The **Day / Evening** button
  switches between the two lighting setups.
* **Camera:** OrbitControls with damping and an optional auto-rotate. You look into the room like a
  dollhouse: walls between the camera and the room are culled, and anything hung on them is hidden.

## Chair placement (scale, position, rotation)

All models go through one helper, `place()` in [`src/main.js`](src/main.js). It first moves the
model's pivot to the bottom-centre of its bounding box, then applies **scale → rotation → position**.

The four chairs are placed on a circle around the table:

```js
const a = deg(c.angle + 45);                    // 45°, 135°, 225°, 315°
const r = tableRadius + 0.22 + c.offset;        // distance from the table centre
place('dining_chair_02', {
  position: [TABLE_POS.x + Math.sin(a) * r, 0, TABLE_POS.z + Math.cos(a) * r],
  rotationY: a + Math.PI + deg(c.tilt),         // face the table, plus a slight natural tilt
  scale: 0.95,
});
```

* **Scale:** `0.95`, so the chairs match the table, which itself is scaled from ~1 m down to a ~80 cm
  dining height.
* **Position:** around the table, at a distance computed from the table's real bounding box. One chair
  is pulled out a little.
* **Rotation:** each chair is turned to face the table centre, with a few degrees of random-looking
  tilt so the arrangement looks natural.

## Model sources

All assets are from Poly Haven and are licensed **CC0** (public domain).

| Asset | Type | Author(s) | Link |
|---|---|---|---|
| Round Wooden Table 01 | model | Ulan Cabanilla | https://polyhaven.com/a/round_wooden_table_01 |
| Dining Chair 02 (×4) | model | James Ray Cock | https://polyhaven.com/a/dining_chair_02 |
| Modern Ceiling Lamp 01 | model | James Ray Cock | https://polyhaven.com/a/modern_ceiling_lamp_01 |
| Ceramic Vase 01 | model | James Ray Cock | https://polyhaven.com/a/ceramic_vase_01 |
| Brass Candleholders | model | Tina | https://polyhaven.com/a/brass_candleholders |
| Vintage Cabinet 01 | model | Rico Cilliers | https://polyhaven.com/a/vintage_cabinet_01 |
| Classic Console 01 | model | Kirill Sannikov | https://polyhaven.com/a/ClassicConsole_01 |
| Ornate Mirror 01 | model | James Ray Cock | https://polyhaven.com/a/ornate_mirror_01 |
| Sofa 03 | model | Fran Calvente | https://polyhaven.com/a/sofa_03 |
| Throw Pillows 01 | model | Serhii Khromov | https://polyhaven.com/a/throw_pillows_01 |
| Modern Coffee Table 01 | model | Amin | https://polyhaven.com/a/modern_coffee_table_01 |
| Mid Century Lounge Chair | model | Kuutti Siitonen | https://polyhaven.com/a/mid_century_lounge_chair |
| Side Table 01 | model | James Ray Cock | https://polyhaven.com/a/side_table_01 |
| Hanging Picture Frame 01 | model | James Ray Cock | https://polyhaven.com/a/hanging_picture_frame_01 |
| Potted Plant 01 | model | Rico Cilliers | https://polyhaven.com/a/potted_plant_01 |
| Potted Plant 02 | model | Rico Cilliers | https://polyhaven.com/a/potted_plant_02 |
| Potted Plant 04 | model | James Ray Cock | https://polyhaven.com/a/potted_plant_04 |
| Herringbone Parquet | texture | Jenelle van Heerden, Sergej Majboroda | https://polyhaven.com/a/herringbone_parquet |
| Painted Plaster Wall | texture | Amal Kumar | https://polyhaven.com/a/painted_plaster_wall |
| Brown Photostudio 02 | HDRI | Sergej Majboroda | https://polyhaven.com/a/brown_photostudio_02 |

The rugs and the sky behind the window are drawn in code with canvas textures. The walls, window
frame and baseboards are built from Three.js geometry.

## Project structure

```
index.html          page + UI overlay
src/main.js         scene, room, lighting, model placement
src/style.css       UI styling
public/models/      Poly Haven glTF models (1k textures)
public/textures/    floor and wall PBR textures
public/hdri/        environment map
credits.json        machine-readable list of all assets
```
