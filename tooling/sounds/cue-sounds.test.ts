import fs from 'node:fs';
import path from 'node:path';

import { BEEP_VOLUME, CUE_SOUNDS, SAMPLE_RATE, createBeepWav, writeCueSounds } from './cue-sounds';

const ASSETS_DIR = path.join(__dirname, '..', '..', 'assets', 'sounds');
const HEADER_BYTES = 44;
const MAX_SAMPLE = 32767;

const samplesOf = (wav: Buffer): number[] =>
  Array.from({ length: (wav.length - HEADER_BYTES) / 2 }, (_, index) =>
    wav.readInt16LE(HEADER_BYTES + index * 2),
  );

describe('createBeepWav', () => {
  const spec = { frequencyHz: 1000, durationMs: 100 };
  const wav = createBeepWav(spec);
  const sampleCount = (SAMPLE_RATE * spec.durationMs) / 1000;

  it('writes a 16-bit mono PCM WAV header', () => {
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.readUInt32LE(4)).toBe(36 + sampleCount * 2);
    expect(wav.toString('ascii', 8, 16)).toBe('WAVEfmt ');
    expect([wav.readUInt32LE(16), wav.readUInt16LE(20), wav.readUInt16LE(22)]).toEqual([16, 1, 1]);
    expect([wav.readUInt32LE(24), wav.readUInt32LE(28)]).toEqual([SAMPLE_RATE, SAMPLE_RATE * 2]);
    expect([wav.readUInt16LE(32), wav.readUInt16LE(34)]).toEqual([2, 16]);
    expect(wav.toString('ascii', 36, 40)).toBe('data');
    expect(wav.readUInt32LE(40)).toBe(sampleCount * 2);
    expect(wav.length).toBe(HEADER_BYTES + sampleCount * 2);
  });

  it('fades in and out (no click) and peaks at the beep volume', () => {
    const samples = samplesOf(wav);
    const peak = Math.max(...samples.map(Math.abs));

    expect(samples[0]).toBe(0);
    expect(samples.at(-1)).toBe(0);
    expect(peak).toBeLessThanOrEqual(Math.round(BEEP_VOLUME * MAX_SAMPLE));
    expect(peak).toBeGreaterThan(Math.round(0.9 * BEEP_VOLUME * MAX_SAMPLE));
  });

  it('sounds at the requested pitch', () => {
    const signs = samplesOf(wav)
      .map(Math.sign)
      .filter((sign) => sign !== 0);
    const crossings = signs.slice(1).filter((sign, index) => sign !== signs[index]).length;
    const expected = (2 * spec.frequencyHz * spec.durationMs) / 1000;

    expect(Math.abs(crossings - expected)).toBeLessThanOrEqual(2);
  });

  it('is deterministic', () => {
    expect(createBeepWav(spec).equals(wav)).toBe(true);
  });
});

describe('cue sounds', () => {
  it('defines a short beep for 3-2-1 and a long beep for step starts (A6)', () => {
    expect(Object.keys(CUE_SOUNDS)).toEqual(['beep-short.wav', 'beep-long.wav']);
    expect(CUE_SOUNDS['beep-short.wav'].durationMs).toBeLessThan(
      CUE_SOUNDS['beep-long.wav'].durationMs,
    );
  });

  it('writes every cue sound into the output folder', () => {
    const written: string[] = [];

    writeCueSounds('out', (file) => {
      written.push(file);
    });

    expect(written).toEqual([
      path.join('out', 'beep-short.wav'),
      path.join('out', 'beep-long.wav'),
    ]);
  });

  it.each(Object.entries(CUE_SOUNDS))(
    'ships %s exactly as generated (npm run sounds:generate)',
    (name, spec) => {
      expect(fs.readFileSync(path.join(ASSETS_DIR, name)).equals(createBeepWav(spec))).toBe(true);
    },
  );
});
