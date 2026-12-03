export async function scoreMp3(
  notes: number[][],
  secondsPerBeat: number,
  play: (context: OfflineAudioContext, pitches: number[], time: number) => void
): Promise<Blob> {
  const lameMod = await import('@breezystack/lamejs');
  const Mp3Encoder = lameMod.Mp3Encoder ?? (lameMod as unknown as { default?: { Mp3Encoder?: typeof lameMod.Mp3Encoder } }).default?.Mp3Encoder;
  if (!Mp3Encoder) {
    throw new Error('No se pudo cargar el codificador MP3.');
  }

  // Let the browser paint the "Generando MP3..." state before rendering audio
  await new Promise((resolve) => window.setTimeout(resolve, 20));

  const sampleRate = 44100;
  const totalSec = Math.max(1.5, notes.length * secondsPerBeat + 3.4);
  const context = new OfflineAudioContext(1, Math.ceil(totalSec * sampleRate), sampleRate);
  notes.forEach((chord, index) => {
    if (chord.length) play(context, chord, index * secondsPerBeat);
  });
  const rendered = (await context.startRendering()).getChannelData(0);

  const samples = new Int16Array(rendered.length);
  for (let index = 0; index < rendered.length; index++) {
    samples[index] = Math.round(Math.max(-1, Math.min(1, rendered[index])) * 32767);
  }

  const encoder = new Mp3Encoder(1, sampleRate, 128);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  for (let offset = 0; offset < samples.length; offset += 1152) {
    const encoded = encoder.encodeBuffer(samples.subarray(offset, offset + 1152));
    if (encoded.length > 0) chunks.push(new Uint8Array(encoded));
  }
  const flushed = encoder.flush();
  if (flushed.length > 0) chunks.push(new Uint8Array(flushed));
  return new Blob(chunks, { type: 'audio/mpeg' });
}
