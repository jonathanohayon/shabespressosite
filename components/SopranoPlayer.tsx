"use client";

import { Player } from "@remotion/player";
import SopranoComposition from "./SopranoComposition";

export default function SopranoPlayer() {
  return (
    <Player
      component={SopranoComposition}
      durationInFrames={180}
      compositionWidth={1920}
      compositionHeight={1080}
      fps={30}
      loop
      autoPlay
      style={{ width: "100%", height: "100%" }}
    />
  );
}
