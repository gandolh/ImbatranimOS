// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TransportBar } from "./TransportBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
const nothing = () => undefined;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <TransportBar
        isPlaying={false}
        currentTime={42}
        duration={204}
        volume={0.7}
        muted={false}
        canPrev
        canNext
        disabled={false}
        onTogglePlay={nothing}
        onSeek={nothing}
        onVolumeChange={nothing}
        onToggleMute={nothing}
        onPrev={nothing}
        onNext={nothing}
        buffered={[]}
        playbackRate={1}
        onRateChange={nothing}
        onSkip={nothing}
        repeat="off"
        onCycleRepeat={nothing}
        shuffle={false}
        onToggleShuffle={nothing}
        onFullscreen={nothing}
        subtitlesOn
        onToggleSubtitles={nothing}
      />,
    ),
  );
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("the Media Player's controls", () => {
  it("are met once each, by the same names and in the same order, however their rows break", () => {
    const names = [...container.querySelectorAll("[aria-label]")].map((control) => control.getAttribute("aria-label"));
    expect(names).toEqual([
      "Seek",
      "Previous track",
      "Back 5 seconds",
      "Play",
      "Forward 5 seconds",
      "Next track",
      "Shuffle",
      "Repeat: off",
      "Subtitles",
      "Playback speed",
      "Mute",
      "Volume",
      "Fullscreen",
    ]);
  });
});
