export async function scoreMp3(notes: number[][], secondsPerBeat: number,
  play: (context: OfflineAudioContext, pitches: number[], time: number) => void) {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const sampleRate = 44100;
  const context = new OfflineAudioContext(1, Math.ceil((notes.length * secondsPerBeat + 1.2) * sampleRate), sampleRate);
  notes.forEach((chord, index) => { if (chord.length) play(context, chord, index * secondsPerBeat); });
  const rendered = (await context.startRendering()).getChannelData(0);
  const samples = new Int16Array(rendered.length);
  for (let index = 0; index < rendered.length; index++) {
    samples[index] = Math.round(Math.max(-1, Math.min(1, rendered[index])) * 32767);
  }
  const encoder = new Mp3Encoder(1, sampleRate, 128);
  const chunks: ArrayBuffer[] = [];
  for (let offset = 0; offset < samples.length; offset += 1152) {
    chunks.push(Uint8Array.from(encoder.encodeBuffer(samples.subarray(offset, offset + 1152))).buffer);
  }
  chunks.push(Uint8Array.from(encoder.flush()).buffer);
  return new Blob(chunks, { type: 'audio/mpeg' });
}
