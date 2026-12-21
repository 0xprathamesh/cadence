import React, { useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
export default function Devices() {
  const [message, update] = useState("Speak to check your microphone level."),
    meter = useRef();
  useEffect(() => {
    let stream,
      ctx,
      id,
      done = false;
    async function test() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (done) return stream.getTracks().forEach((t) => t.stop());
        ctx = new AudioContext();
        const a = ctx.createAnalyser();
        ctx.createMediaStreamSource(stream).connect(a);
        const data = new Uint8Array(a.frequencyBinCount);
        id = setInterval(() => {
          a.getByteFrequencyData(data);
          meter.current.value = Math.max(...data);
        }, 80);
      } catch {
        update("Microphone unavailable. Check your browser permissions.");
      }
    }
    test();
    return () => {
      done = true;
      clearInterval(id);
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close();
      window.speechSynthesis?.cancel();
    };
  }, []);
  return (
    <>
      <p>{message}</p>
      <meter ref={meter} max="255" />
      <button
        className="secondary"
        onClick={() =>
          window.speechSynthesis?.speak(
            new SpeechSynthesisUtterance(
              "Welcome to Cadence. Can you hear me?",
            ),
          )
        }
      >
        <Volume2 />
        Test speaker
      </button>
    </>
  );
}
