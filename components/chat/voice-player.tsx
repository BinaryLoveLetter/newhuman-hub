"use client";

import { useState, useRef, useEffect, memo } from "react";
import { Play, Pause, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface VoicePlayerProps {
  audioUrl: string;
  duration: number;
  transcript?: string;
}

export const VoicePlayer = memo(function VoicePlayer({ audioUrl, duration, transcript }: VoicePlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showTranscript, setShowTranscript] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(audioUrl);
    audioRef.current = audio;

    audio.onended = () => { setPlaying(false); setProgress(0); };
    audio.ontimeupdate = () => {
      if (audio.duration) setProgress((audio.currentTime / audio.duration) * 100);
    };

    return () => { audio.pause(); audio.src = ""; };
  }, [audioUrl]);

  function togglePlay() {
    if (!audioRef.current) return;
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play();
      setPlaying(true);
    }
  }

  function formatDuration(seconds: number) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  }

  return (
    <div className="flex items-center gap-3 rounded-lg bg-accent/50 px-3 py-2 max-w-xs">
      <Button size="icon" variant="ghost" className="shrink-0 h-8 w-8" onClick={togglePlay}>
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </Button>
      <div className="flex-1 min-w-0">
        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
          <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${progress}%` }} />
        </div>
        <div className="flex items-center gap-1 mt-1">
          <Volume2 className="h-3 w-3 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">{formatDuration(duration)}</span>
        </div>
      </div>
      {transcript && (
        <button onClick={() => setShowTranscript(!showTranscript)} className="text-xs text-muted-foreground hover:text-foreground shrink-0">
          文字
        </button>
      )}
      {showTranscript && transcript && (
        <div className="absolute mt-1 rounded-md border bg-card p-2 text-xs shadow-md z-10 max-w-[200px]">
          {transcript}
        </div>
      )}
    </div>
  );
});