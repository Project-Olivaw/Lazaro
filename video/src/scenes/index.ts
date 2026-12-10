/** Scenes only this video has. A card in the timeline names one of them in its `card` field. */
import React from "react";

import { Card } from "../kit/types";

export const SCENES: Record<string, React.FC<{ card: Card; dur: number }>> = {};
