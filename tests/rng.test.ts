import { describe, it, expect, vi } from 'vitest';
import { CryptoDie, ScriptedDie } from '../src/engine/rng.ts';

describe('ScriptedDie', () => {
  it('yields its sequence and then loops', () => {
    const die = new ScriptedDie([1, 2, 3]);
    expect([die.roll(), die.roll(), die.roll(), die.roll()]).toEqual([
      1, 2, 3, 1,
    ]);
  });

  it('refuses an empty sequence', () => {
    expect(() => new ScriptedDie([])).toThrow();
  });
});

describe('CryptoDie', () => {
  function feedBytes(bytes: number[]) {
    let next = 0;
    return vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
      (array as unknown as Uint8Array)[0] = bytes[next++]!;
      return array;
    });
  }

  // Taking 252..255 as they come would favor 1 to 4 by under 2%, far too
  // little for the sampled test below to notice.
  it('redraws the bytes that would bias the result', () => {
    const source = feedBytes([252, 253, 254, 255, 0]);
    expect(new CryptoDie().roll()).toBe(1);
    expect(source).toHaveBeenCalledTimes(5);
    source.mockRestore();
  });

  it('gives every face the same share of the bytes it accepts', () => {
    const source = feedBytes(Array.from({ length: 252 }, (_, i) => i));
    const die = new CryptoDie();
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 252; i++) counts[die.roll() - 1]!++;
    expect(counts).toEqual([42, 42, 42, 42, 42, 42]);
    source.mockRestore();
  });
  // Both cases hammer crypto.getRandomValues thousands of times; shared CI
  // runners can be slow enough to brush the default 5s timeout, so these get
  // explicit headroom rather than risking a flaky red build.
  it('only ever returns 1..6', () => {
    const die = new CryptoDie();
    for (let i = 0; i < 5000; i++) {
      const v = die.roll();
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
      expect(Number.isInteger(v)).toBe(true);
    }
  }, 15000);

  it('is roughly uniform (no face wildly over- or under-represented)', () => {
    const die = new CryptoDie();
    const counts = [0, 0, 0, 0, 0, 0];
    const n = 60000;
    for (let i = 0; i < n; i++) counts[die.roll() - 1]!++;
    const expected = n / 6;
    for (const c of counts) {
      // Generous +/-15% band: catches bias, tolerates normal variance.
      expect(c).toBeGreaterThan(expected * 0.85);
      expect(c).toBeLessThan(expected * 1.15);
    }
  }, 15000);
});
