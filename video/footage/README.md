# Footage goes here

Drop your recordings in this folder, named after the slot they fill. The names, what to film and
what to say are in [`../SHOTLIST.md`](../SHOTLIST.md).

```
footage/hook.mp4        the robot walking, for the first 12 seconds
footage/a1.mov          step A1 ... one file per build step
footage/thumb.jpg       a real photo for the thumbnail (optional)
footage/vo/how.m4a      a voice line recorded on its own (optional), named after its segment
footage/music.mp3       background music (optional, played quietly under everything)
```

- Landscape, 1080p or 4K, 30 fps. `.mp4`, `.mov` or `.m4v`, straight from the phone.
- Record longer than the aim: it is trimmed in `src/timeline.ts` (`in`, `out`).
- A slot with no file keeps its placeholder, so the video always renders.
- Nothing in this folder is committed to git except this file.

Then run `pnpm sync` in `video/`.
