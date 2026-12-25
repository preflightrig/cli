# Brand

`logo.svg` is the mark of preflightrig and of galacalero.com: code brackets around a test tube.
One mark for everything, because it is one idea: test it before you trust it.

**This folder is the owner of the mark and its colours.** Any other place has a copy or a link. Change it here, with the yes of @gala1234, and never in a copy.

**Do not redraw it.** The shape, the proportions, the brackets and the continuous liquid are the mark. On another background use the same strokes, larger or smaller. A tube without brackets, wider or with text in the liquid is another logo.

**To copy it in another project:** declare the copies in a `copies.json`, and run `sync.mjs` (it is one more copy). Its first lines say how. In CI, without `--write`, it fails when a copy is old or edited, and also when it cannot look.

```json
{
  "source": "https://raw.githubusercontent.com/preflightrig/cli/main/docs/brand",
  "copies": { "brand/logo.svg": "logo.svg", "brand/tokens.css": "tokens.css", "brand/sync.mjs": "sync.mjs" }
}
```

| Colour   | Hex       | Use                    |
| -------- | --------- | ---------------------- |
| Blue     | `#2563EB` | Tile                   |
| White    | `#FFFFFF` | Brackets, tube, bubbles |
| Green    | `#10B981` | Liquid                 |
| Obsidian | `#111317` | Text, dark tiles       |

- `tokens.css` has every colour, the type and the sizes, with what each one means.
- `logo.png` is its 256 × 256 export, for the READMEs: npm shows the English one on the package page.
- `logo-square.svg` is the same mark full-bleed, for places that round the corners themselves
  (GitHub and X avatars). `avatar.png` is its 500 × 500 export, for the GitHub organization avatar.
- `logo-working.svg` is the mark while something runs: the liquid rises and falls, and bubbles go up.
  It stays still for people who ask for reduced motion. Use it on the web and in videos.
- `tube/logo.js` draws the mark while `check` works, for web and video, on the same clock as the
  terminal (`src/tube.js`). `node docs/brand/tube/play.mjs --slow` shows the terminal one.

Purple `#A855F7` means not known yet, green right, red `#EF4444` a problem, amber `#F59E0B` a question.

The check is no longer the mark. It is a result, next to `✗` and `?`. Always write the result too:
colour alone does not tell it to everyone.
