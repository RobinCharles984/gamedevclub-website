let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) return null;

  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  return audioCtx;
}

export function unlockNotificationAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

function playNotes(
  notes: { freq: number; offset: number; duration: number; peak?: number }[]
): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') return;

    const now = ctx.currentTime;

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + note.offset;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(note.peak ?? 0.07, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + note.duration + 0.01);
    }
  } catch {
    // Falha silenciosa caso o dispositivo bloqueie áudio
  }
}

export function playMessageChime(): void {
  playNotes([
    { freq: 587.33, offset: 0, duration: 0.09 }, // D5
    { freq: 880.0, offset: 0.08, duration: 0.14 }, // A5
  ]);
}

export function playPostChime(): void {
  playNotes([
    { freq: 523.25, offset: 0, duration: 0.09, peak: 0.06 }, // C5
    { freq: 659.25, offset: 0.07, duration: 0.09, peak: 0.06 }, // E5
    { freq: 783.99, offset: 0.14, duration: 0.16, peak: 0.07 }, // G5
  ]);
}