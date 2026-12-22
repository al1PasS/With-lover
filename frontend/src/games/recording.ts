export const timeLimit = 10;
const rate = 16000;

export async function prepareClip(blob: Blob): Promise<Blob> {
  let audio: AudioBuffer;
  try {
    const decoder = new OfflineAudioContext(1, rate * timeLimit, rate);
    audio = await decoder.decodeAudioData(await blob.arrayBuffer());
  } catch {
    throw new Error("浏览器未能解码这次录音，请重新录制或换用其他浏览器。");
  }
  return waveClip(audio.getChannelData(0));
}

// Use the same compact, uncompressed format for playback on the other device.
export function waveClip(samples: Float32Array) {
  const n = Math.min(samples.length, rate * timeLimit);
  if (n < rate / 2) throw new Error("录音太短了，请至少哼半秒。");
  const data = new DataView(new ArrayBuffer(n * 2 + 44));
  function tag(offset: number, text: string) {
    for (let i = 0; i < text.length; i++)
      data.setUint8(offset + i, text.charCodeAt(i));
  }
  tag(0, "RIFF");
  data.setUint32(4, 36 + n * 2, true);
  tag(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  tag(36, "data");
  data.setUint32(40, n * 2, true);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const value = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
    peak = Math.max(peak, Math.abs(value));
    data.setInt16(44 + i * 2, value, true);
  }
  if (peak < 16) throw new Error("没有听到声音，请靠近麦克风再试一次。");
  return new Blob([data.buffer], { type: "audio/wav" });
}
