/** Little synthesised sounds. Nothing to download. */
let context: AudioContext | null = null;

/** Browsers only allow sound that starts from a tap, so call this from one. */
export function allowSound(): void {
  try {
    context ??= new AudioContext();
    void context.resume();
  } catch {
    context = null; // The game works fine in silence.
  }
}

function note(frequency: number, delay: number, seconds: number, volume = 0.16): void {
  if (context?.state !== 'running') return;
  const start = context.currentTime + delay;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  gain.connect(context.destination);
  // A quieter, higher partner makes it ring like a bell.
  for (const [multiple, share] of [[1, 1], [2.76, 0.25]] as const) {
    const oscillator = context.createOscillator();
    const level = context.createGain();
    oscillator.frequency.value = frequency * multiple;
    level.gain.value = share;
    oscillator.connect(level).connect(gain);
    oscillator.start(start);
    oscillator.stop(start + seconds);
  }
}

/** One lesson done. */
export function chime(): void {
  note(784, 0, 0.5);
  note(1175, 0.1, 0.7);
}

/** All of them done. */
export function fanfare(): void {
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(f, i * 0.11, i === 5 ? 1.3 : 0.4));
}
