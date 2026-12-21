import React from "react";
import Orb from "./orb";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Maximize,
  Minimize,
  ChevronDown,
  VolumeX,
  Settings2,
  Volume2,
} from "lucide-react";
export default function Stage({
  active,
  full,
  talk,
  busy,
  video,
  camera,
  profile,
  show,
  thinking,
  listening,
  online,
  mute,
  mic,
  cameraToggle,
  sound,
  volume,
  expand,
  remaining,
}) {
  return (
    <section className={"stage " + (full ? "full" : "")}>
      <Orb active={talk} />
      <div className="top">
        <span className="badge">
          <i />
          {busy ? "Connecting" : active ? remaining : "Ready"}
        </span>
        <button title="Expand preview" onClick={() => expand(!full)}>
          {full ? <Minimize /> : <Maximize />}
        </button>
      </div>
      {video && <video muted playsInline autoPlay ref={camera} />}
      <div className="identity">
        {active ? (
          <h2>{profile.name}</h2>
        ) : (
          <button
            className="choose-profile"
            disabled={busy}
            title="Choose interviewer"
            onClick={() => show("Choose interviewer")}
          >
            {profile.name}
            <ChevronDown />
          </button>
        )}
        {talk
          ? "Speaking…"
          : thinking
            ? "Thinking…"
            : listening
              ? "Listening…"
              : profile.locale + " · AI Interviewer"}
      </div>
      <div className="controls">
        {[
          [
            mute ? MicOff : Mic,
            active && !online
              ? "Dictate answer"
              : mute
                ? "Unmute microphone"
                : "Mute microphone",
            mic,
            mute,
          ],
          [video ? Video : VideoOff, "Toggle camera", cameraToggle, !video],
          [sound ? Volume2 : VolumeX, "Toggle voice", volume, !sound],
          [Settings2, "Settings", () => show("Settings")],
        ].map(([Icon, name, fn, off]) => (
          <button
            key={name}
            disabled={busy}
            className={off ? "off" : ""}
            title={name}
            onClick={fn}
          >
            <Icon />
          </button>
        ))}
      </div>
    </section>
  );
}
