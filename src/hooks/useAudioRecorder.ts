"use client";

import { useCallback, useRef, useState } from "react";

interface UseAudioRecorderOptions {
  chunkIntervalMs?: number;
  onChunkReady: (blob: Blob) => void;
}

export function useAudioRecorder({
  chunkIntervalMs = 30000,
  onChunkReady,
}: UseAudioRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const onChunkReadyRef = useRef(onChunkReady);
  onChunkReadyRef.current = onChunkReady;

  const getMimeType = useCallback(() => {
    return MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : "audio/webm";
  }, []);

  const startNewRecorder = useCallback(() => {
    const stream = streamRef.current;
    if (!stream?.active) return;

    const mimeType = getMimeType();
    const recorder = new MediaRecorder(stream, { mimeType });
    chunksRef.current = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      if (chunksRef.current.length > 0) {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        onChunkReadyRef.current(blob);
      }
    };

    recorder.start();
    mediaRecorderRef.current = recorder;
  }, [getMimeType]);

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      startNewRecorder();
      setIsRecording(true);

      intervalRef.current = setInterval(() => {
        const currentRecorder = mediaRecorderRef.current;
        if (currentRecorder?.state === "recording") {
          // Stop fires onstop → sends blob → then we start a fresh recorder
          currentRecorder.stop();
          setTimeout(() => startNewRecorder(), 50);
        }
      }, chunkIntervalMs);
    } catch (err) {
      console.error("Failed to start recording:", err);
      throw err;
    }
  }, [chunkIntervalMs, startNewRecorder]);

  const stop = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    mediaRecorderRef.current = null;
    setIsRecording(false);
  }, []);

  return { isRecording, start, stop };
}
