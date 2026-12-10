# Storyboard: Lázaro

One 16:9 YouTube video, 1920 x 1080 at 30 fps, about 4 minutes once the footage is in. The data is
`src/timeline.ts`; this page is the idea behind it.

## Concept

**"It learned to get up."** A 25 dollar robot falls over and stands back up, and nobody wrote that
move. The video shows the get-up first, then where it came from (a simulator, half a million tries),
then how small the real thing is: three printed parts and two hobby servos you can build in an hour.

- **Voice:** short lines in English, one idea each, about 50 seconds of talking. Lines are in `SHOTLIST.md`.
- **Look:** the assembly manual, moving. Blue for structure, yellow for the step you are on.
- **Rule:** show the robot failing at least once. The honest failure is what makes the success believable.

## Reads

| When | Segment | The viewer must understand |
| --- | --- | --- |
| 0:00 | Hook (footage) | It gets up by itself. How? |
| 0:10 | Title card | What this is and who made it |
| 0:15 | Simulator clips (already in the repo) | It learned by trial and error, in simulation |
| 0:35 | Simulator to chip card | The same network runs on a tiny chip, in whole numbers |
| 0:47 | Parts card, bench test | It is cheap, and you test before you assemble |
| 1:11 | A Base, B Link, C Arm, D Together | Eight steps, each one a servo, a board or a horn |
| 2:47 | First run | It stands; the app shows its senses; it gets up; sometimes it does not |
| 3:21 | End card | Where to get everything |

Times are with every slot at its placeholder length; `pnpm docs` rewrites the real ones.

## Filming notes

- The hook and the get-ups: camera at table height, side on, plain background. The robot is 17 cm tall: get close.
- Build steps: camera above the table looking down. The parts are small, so fill the frame with hands and part.
- Keep the top-left and both bottom corners free: overlays sit there.
- The two simulator slots are filled automatically from `docs/images/` by `prepare.sh`.
