// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
import React from "react";
import { Composition } from "remotion";

import { totalSeconds } from "./layout";
import { FPS, H, W } from "./theme";
import { Thumbnail } from "./Thumbnail";
import { Tutorial } from "./Tutorial";

export const Root: React.FC = () => (
  <>
    <Composition id="Tutorial" component={Tutorial} width={W} height={H} fps={FPS} durationInFrames={Math.round(totalSeconds() * FPS)} />
    <Composition id="Thumb" component={Thumbnail} width={1280} height={720} fps={FPS} durationInFrames={1} />
  </>
);
