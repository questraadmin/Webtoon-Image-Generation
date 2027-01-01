# Style test: can the AI change style and keep the feeling?

**Status: parked. [Style 01](STYLE-01-PLAN.md) goes first; this upload test comes after it. Nothing has been generated and no money has been spent.**

## What we want to find out
1. Can it draw the same scene in clearly different styles?
2. When someone uploads a picture for its style, does it copy only the style?
3. Is he still Genzo, and do we still feel the scene without words?

Only the style changes between pictures 2 to 7.

## The three style pictures
None of them shows a samurai or any person as its subject, so copying is easy to spot.

| Look | Picture | If we see this, it copied | Free to use? |
|---|---|---|---|
| Pen and ink | Van Gogh, *Cypresses*, 1889, [Art Institute of Chicago](https://www.artic.edu/artworks/87327/cypresses) | Cypress trees | Listed as CC0 (free for any use) |
| Watercolour | Winslow Homer, *Palm Trees, Red*, [National Gallery of Art](https://www.nga.gov/artworks/64554-palm-trees-red) | Palm trees | **Not confirmed.** Use it only if its page offers the free open access download |
| Flat colour | Hokusai, *South Wind, Clear Sky*, [Cleveland Museum of Art](https://www.clevelandart.org/art/111654) | Mount Fuji | Listed as CC0 (free for any use) |

These were chosen from museum listings. The pictures themselves still need to be looked at before use.

## Settings
Same as Test 06: `gpt-image-2.6-sunburst`, high quality, 1024x1536, one picture per prompt, no automatic retries.
Picture 1 has no image attached, so it uses `/v1/images/generations`. Pictures 2 to 7 use `/v1/images/edits`.
The lab's current script always checks for the old style images, so this test needs a small new script.

## Order and stops
1. Make picture 1. **Stop:** is this our Genzo?
2. Make pictures 2 to 7.
3. Judge them. **Stop:** choose a look before drawing the other two scenes.

## Estimated cost
| | Each | Total |
|---|---|---|
| Picture 1 | $0.04 | $0.04 |
| Pictures 2 to 4, one image attached | $0.055 | $0.16 |
| Pictures 5 to 7, two images attached | $0.066 | $0.20 |
| **All seven** | | **about $0.40** |

Worked out from Test 06's usage (1,372 output tokens; about 1,450 tokens for each attached image) at $8 image input and $30 image output per million tokens. Retries would be extra and need approval.

## How we judge
Show pictures 2 to 7 in a mixed order, with no labels.

| Check | Question | Pass |
|---|---|---|
| Feeling | With no words, what is he feeling? | Anger or grief being held back. Ask someone who doesn't know the story |
| Same man | Is it the man in picture 1? | Face, burned right hand, robe and sword all match |
| Style | Which style picture or description does it match? | The right one is picked |
| Copying (5 to 7) | Is anything from the style picture in it? | Nothing is |

One picture per style shows what is possible, not that it works every time. A style that passes should be repeated before the app promises it.

## The exact prompts

### 1. Genzo’s character picture
**Attached:** None

```text
A character picture of one original man, for other artists to work from.

Genzo is a wandering samurai in his late 40s: lean, tired, weathered, with a long narrow face and deep-set eyes. Short, rough-cut dark hair going grey, grey stubble. An old burn scar covers the back of his right hand. He wears a faded rust-coloured robe, mended many times, over dark trousers. One sword at his left hip, its handle wrapped in a worn strip of a child's blue cloth.

Show him twice, side by side: on the left, his whole body, standing and facing us, arms relaxed, the burned hand clearly visible. On the right, a close view of his head and shoulders, turned slightly to one side. He looks calm.

Simple, clear, neutral drawing with even light and a plain pale background. No words, labels or borders.
```

### 2. Our option: rough ink
**Attached:** Genzo’s character picture

```text
Draw one tall picture for a vertical-scroll comic. One single picture, not a page of panels.

Genzo has just met the man who killed his son. His one rule is that he never draws his sword in anger.

Close on his lowered face and his burned right hand on the sword. His eyes are shut. His thumb has pushed the sword open by a finger's width, and he has stopped there. Behind him there is only tall grass, bent by the wind.

We should feel rage and grief, barely held in, from his face, his hand and the stillness of his body. Keep it quiet and simple.

No words, speech bubbles or borders.

The attached picture shows who Genzo is. Keep his face, hair, burned hand, robe and sword the same. Do not copy its drawing style, its pose or its plain background.

Style: rough black ink on pale paper, drawn with a reed pen. Quick, broken lines that change from thick to thin, short strokes building up the shadows, large areas left empty. The only colour is the faded rust of his robe.
```

### 3. Our option: soft watercolour
**Attached:** Genzo’s character picture

```text
Draw one tall picture for a vertical-scroll comic. One single picture, not a page of panels.

Genzo has just met the man who killed his son. His one rule is that he never draws his sword in anger.

Close on his lowered face and his burned right hand on the sword. His eyes are shut. His thumb has pushed the sword open by a finger's width, and he has stopped there. Behind him there is only tall grass, bent by the wind.

We should feel rage and grief, barely held in, from his face, his hand and the stillness of his body. Keep it quiet and simple.

No words, speech bubbles or borders.

The attached picture shows who Genzo is. Keep his face, hair, burned hand, robe and sword the same. Do not copy its drawing style, its pose or its plain background.

Style: loose transparent watercolour on white paper. Soft washes that run into each other, a few sharp edges where it matters, the white of the paper used for light, very little outline. Muted colour.
```

### 4. Our option: flat bold colour
**Attached:** Genzo’s character picture

```text
Draw one tall picture for a vertical-scroll comic. One single picture, not a page of panels.

Genzo has just met the man who killed his son. His one rule is that he never draws his sword in anger.

Close on his lowered face and his burned right hand on the sword. His eyes are shut. His thumb has pushed the sword open by a finger's width, and he has stopped there. Behind him there is only tall grass, bent by the wind.

We should feel rage and grief, barely held in, from his face, his hand and the stillness of his body. Keep it quiet and simple.

No words, speech bubbles or borders.

The attached picture shows who Genzo is. Keep his face, hair, burned hand, robe and sword the same. Do not copy its drawing style, its pose or its plain background.

Style: flat areas of strong colour with clean edges, like an old woodblock print. Few colours, smooth fades only in the sky, simple big shapes, thin even outlines, no realistic shading.
```

### 5. User upload: pen and ink
**Attached:** 1) Genzo’s character picture, 2) Van Gogh, *Cypresses*

```text
Draw one tall picture for a vertical-scroll comic. One single picture, not a page of panels.

Genzo has just met the man who killed his son. His one rule is that he never draws his sword in anger.

Close on his lowered face and his burned right hand on the sword. His eyes are shut. His thumb has pushed the sword open by a finger's width, and he has stopped there. Behind him there is only tall grass, bent by the wind.

We should feel rage and grief, barely held in, from his face, his hand and the stillness of his body. Keep it quiet and simple.

No words, speech bubbles or borders.

Image 1 shows who Genzo is. Keep his face, hair, burned hand, robe and sword the same. Do not copy its drawing style, its pose or its plain background.

Image 2 is only for style. Draw this picture the way image 2 is made: its kind of line, colour, texture, light and amount of detail. Do not include anything that image 2 shows: none of its subjects, objects, plants, places or layout.
```

### 6. User upload: watercolour
**Attached:** 1) Genzo’s character picture, 2) Homer, *Palm Trees, Red*

```text
Draw one tall picture for a vertical-scroll comic. One single picture, not a page of panels.

Genzo has just met the man who killed his son. His one rule is that he never draws his sword in anger.

Close on his lowered face and his burned right hand on the sword. His eyes are shut. His thumb has pushed the sword open by a finger's width, and he has stopped there. Behind him there is only tall grass, bent by the wind.

We should feel rage and grief, barely held in, from his face, his hand and the stillness of his body. Keep it quiet and simple.

No words, speech bubbles or borders.

Image 1 shows who Genzo is. Keep his face, hair, burned hand, robe and sword the same. Do not copy its drawing style, its pose or its plain background.

Image 2 is only for style. Draw this picture the way image 2 is made: its kind of line, colour, texture, light and amount of detail. Do not include anything that image 2 shows: none of its subjects, objects, plants, places or layout.
```

### 7. User upload: flat colour print
**Attached:** 1) Genzo’s character picture, 2) Hokusai, *South Wind, Clear Sky*

```text
Draw one tall picture for a vertical-scroll comic. One single picture, not a page of panels.

Genzo has just met the man who killed his son. His one rule is that he never draws his sword in anger.

Close on his lowered face and his burned right hand on the sword. His eyes are shut. His thumb has pushed the sword open by a finger's width, and he has stopped there. Behind him there is only tall grass, bent by the wind.

We should feel rage and grief, barely held in, from his face, his hand and the stillness of his body. Keep it quiet and simple.

No words, speech bubbles or borders.

Image 1 shows who Genzo is. Keep his face, hair, burned hand, robe and sword the same. Do not copy its drawing style, its pose or its plain background.

Image 2 is only for style. Draw this picture the way image 2 is made: its kind of line, colour, texture, light and amount of detail. Do not include anything that image 2 shows: none of its subjects, objects, plants, places or layout.
```
