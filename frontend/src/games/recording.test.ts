import { describe, expect, it } from "vitest";
import { waveClip } from "./recording";
import { normalizeGuess } from "./rules";

describe("十秒哼歌", () => {
  it("歌名匹配忽略全角、标点、空格和英文大小写", () => {
    expect(normalizeGuess("《晴天　ＡBc!》")).toBe("晴天abc");
    expect(normalizeGuess(" … ")).toBe("");
  });
  it("自动裁切超过十秒的录音并生成标准的 WAV 头", async () => {
    const audio = waveClip(new Float32Array(180000).fill(0.5));
    expect(audio.size).toBe(320044);
    const wav = new DataView(await audio.arrayBuffer());
    expect(wav.getUint32(24, true)).toBe(16000);
    expect(wav.getUint32(40, true)).toBe(320000);
    expect(wav.getInt16(44, true)).toBe(16384);
  });
  it("拦截过短和静音的录音", () => {
    expect(() => waveClip(new Float32Array(7999).fill(1))).toThrow(/太短/);
    expect(() => waveClip(new Float32Array(16000))).toThrow(/声音/);
  });
});
