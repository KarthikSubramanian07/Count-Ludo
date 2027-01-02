// @vitest-environment happy-dom
// Drives the real App through a DOM with a fake clock and a fixed die: the
// bugs these cover live in the timing between the engine and the screen.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { App } from '../src/ui/app.ts';
import { loadSave } from '../src/ui/storage.ts';

const ROLL_MS = 440;
const BOT_MS = 480;
const MOVE_MS = 340;

/** Faces the die shows next; a 1 (no move from base) once they run out. */
let faces: number[] = [];

function buttons(label: string): HTMLButtonElement[] {
  return [...document.querySelectorAll('button')].filter(
    (b) => b.textContent === label || b.getAttribute('aria-label') === label
  );
}

function click(label: string, nth = 0): void {
  const btn = buttons(label)[nth];
  if (!btn) throw new Error(`No "${label}" button ${nth}`);
  btn.click();
}

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const roll = () => buttons('Roll')[0]!;
const logRows = () => document.querySelectorAll('.log-list li').length;
const turn = () => document.querySelector('.turn-label')!.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  faces = [];
  vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
    (array as unknown as Uint8Array)[0] = (faces.shift() ?? 1) - 1;
    return array;
  });
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  new App(document.querySelector<HTMLElement>('#app')!).start();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('pausing', () => {
  it('plays the move a bot had already chosen once resumed', async () => {
    faces = [6];
    click('Bot', 0);
    click('Start game');
    await wait(BOT_MS + ROLL_MS);
    expect(logRows()).toBe(1);

    click('Pause');
    await wait(5000);
    expect(loadSave()!.state.phase).toBe('awaiting-move');
    expect(turn()).toContain('paused');

    click('Resume');
    expect(turn()).toContain('thinking');
    await wait(BOT_MS + MOVE_MS);
    const red = loadSave()!.state.players[0]!;
    expect(red.tokens.filter((t) => t.state !== 'base')).toHaveLength(1);
    await wait(BOT_MS + ROLL_MS);
    expect(logRows()).toBe(2);
  });

  it('holds a bot that is paused while its die is rolling', async () => {
    faces = [6];
    click('Bot', 0);
    click('Start game');
    await wait(BOT_MS + ROLL_MS / 2);
    click('Pause');
    await wait(5000);
    expect(loadSave()!.state.phase).toBe('awaiting-move');
    click('Resume');
    await wait(BOT_MS + MOVE_MS);
    expect(loadSave()!.state.phase).toBe('rolling');
  });

  it('disables Roll until the game resumes', () => {
    click('Start game');
    click('Pause');
    expect(roll().disabled).toBe(true);
    click('Resume');
    expect(roll().disabled).toBe(false);
  });

  it('does not re-enable Roll in the middle of a roll', async () => {
    click('Start game');
    click('Roll');
    await wait(ROLL_MS / 2);
    click('Pause');
    click('Resume');
    expect(roll().disabled).toBe(true);
  });
});

describe('starting another game', () => {
  it('draws only the tokens of the seats in play', () => {
    click('4 players');
    click('Start game');
    expect(document.querySelectorAll('.token')).toHaveLength(16);

    click('Back to menu');
    click('2 players');
    click('Start game');
    expect(document.querySelectorAll('.token')).toHaveLength(8);
    expect(document.querySelectorAll('.token-blue')).toHaveLength(0);
  });
});

describe('leaving while something is moving', () => {
  it('keeps a half-finished roll out of the next game', async () => {
    click('4 players');
    click('Start game');
    click('Roll');
    click('Back to menu');
    click('2 players');
    click('Start game');
    await wait(ROLL_MS);
    expect(loadSave()!.state.players).toHaveLength(2);
    expect(logRows()).toBe(0);
  });

  it('keeps a half-finished move from redrawing the next game early', async () => {
    faces = [6];
    click('Start game');
    click('Roll');
    await wait(ROLL_MS);
    document.querySelector<HTMLButtonElement>('.move-picker-btn')!.click();
    click('Back to menu');
    click('Start game');
    click('Roll');
    await wait(MOVE_MS);
    expect(roll().hidden).toBe(false);
  });
});

describe('a roll with no legal move', () => {
  it('stays on the die long enough to read', async () => {
    const pips = () => document.querySelectorAll('.die-pip').length;
    faces = [4];
    click('Start game');
    click('Roll');
    await wait(ROLL_MS);
    expect(pips()).toBe(4);
    await wait(500);
    expect(pips()).toBe(4);
    await wait(500);
    expect(turn()).toContain('Yellow bot');
  });
});

describe('keyboard focus', () => {
  async function playUntilMyTurn(): Promise<void> {
    click('Roll');
    // Browsers drop focus from a button once it is disabled or hidden.
    roll().blur();
    await wait(ROLL_MS);
    for (let i = 0; i < 50 && roll().hidden === false; i++) await wait(100);
    for (let i = 0; i < 50 && roll().hidden; i++) await wait(100);
    expect(roll().disabled).toBe(false);
  }

  it('returns to Roll when the turn comes back', async () => {
    click('Start game');
    expect(document.activeElement).toBe(document.body);
    await playUntilMyTurn();
    expect(document.activeElement).toBe(roll());
  });

  it('is left alone when the player has moved it elsewhere', async () => {
    click('Start game');
    buttons('Toggle sound')[0]!.focus();
    await playUntilMyTurn();
    expect(document.activeElement).toBe(buttons('Toggle sound')[0]);
  });

  it('does not slip behind the open roll log', async () => {
    click('Start game');
    click('Fairness and roll log');
    buttons('Close roll log')[0]!.blur();
    await playUntilMyTurn();
    expect(document.activeElement).toBe(document.body);
  });
});

describe('the setup screen', () => {
  it.each([
    ['a bot between two humans', 1],
    ['a bot in the first seat', 0],
  ])('names players as the game will: %s', (_, botSeat) => {
    click('3 players');
    const choose = (seat: number, label: string) => {
      const row = document.querySelectorAll('.seat')[seat]!;
      const options = [...row.querySelectorAll('button')];
      options.find((b) => b.textContent === label)!.click();
    };
    for (const seat of [0, 1, 2]) {
      choose(seat, seat === botSeat ? 'Bot' : 'Human');
    }
    const shown = [...document.querySelectorAll('.seat-name')].map((el) =>
      el.textContent.replace(/ \(.*\)$/, '')
    );
    click('Start game');
    expect(shown).toEqual(loadSave()!.state.players.map((p) => p.name));
  });

  it('shows the link when the browser refuses the clipboard', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: () => Promise.reject(new Error('denied')) },
    });
    click('\u{1F517} Share with friends');
    await wait(0);
    vi.unstubAllGlobals();
    expect(document.querySelector('.share-note')!.textContent).toBe(
      window.location.href
    );
  });
});
