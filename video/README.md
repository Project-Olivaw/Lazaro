# Tutorial video

The YouTube tutorial for this project, as a [Remotion](https://www.remotion.dev) project: the video
is code plus your footage. Every piece of footage has a named slot; a slot with no clip shows a
placeholder that says what to film, so the whole video renders from day one.

| File | What it is |
| --- | --- |
| [`STORYBOARD.md`](STORYBOARD.md) | The concept, what each part must get across, filming notes |
| [`SHOTLIST.md`](SHOTLIST.md) | Every clip to record: file name, length, what to film, what to say |
| [`YOUTUBE.md`](YOUTUBE.md) | Title options, description with chapters, tags, upload checklist |
| [`footage/`](footage/README.md) | Where your recordings go (not committed) |
| `src/project.ts` | Names, links, thumbnail words, parts card, YouTube text |
| `src/timeline.ts` | The whole video as data |
| `src/scenes/` | Scenes only this video has |
| `src/kit/` and the scripts | Shared Olivaw makerkit files: do not edit them here |

## Workflow

```sh
pnpm install
pnpm dev                 # preview in the browser (Remotion Studio)
pnpm sync                # after adding clips to footage/: converts them, updates the manifest
pnpm docs                # rewrites SHOTLIST.md and YOUTUBE.md (chapter times follow the footage)
./sheet.sh out/sheet.png 3 20 60 120   # stills at those seconds: look before rendering
./render.sh              # out/<project>-tutorial-<date>.mp4 and out/thumbnail-1280x720.png
pnpm verify              # type check and timeline check
```

Needs Node 20 or newer, pnpm and ffmpeg.

## Finishing the edit

1. Record the clips in `SHOTLIST.md` and save them in `footage/` under the listed names.
2. `pnpm sync`. Each clip replaces its placeholder at its full length.
3. Trim: a slot takes `in` and `out` (seconds inside the clip) and `mute`. Steps generated from
   the manual are trimmed in the `TRIMS` table of `src/timeline.ts`.
4. Voice: talk in the clip itself, or record a line separately as `footage/vo/<slot>.m4a`.
5. `./render.sh`, then upload with the text in `YOUTUBE.md`.
