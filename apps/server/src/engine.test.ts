import { describe, expect, it } from "vitest";
import { classicDefs } from "@arena/shared";
import * as E from "./engine";

const total = (s: E.GState) => s.draw.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length, 0);

describe("classic deck", () => {
  it("has 108 cards and unique definitions", () => {
    const d = classicDefs();
    expect(d.reduce((a, x) => a + x.qty, 0)).toBe(108);
    expect(new Set(d.map((x) => x.defId)).size).toBe(d.length);
  });
});
describe("engine", () => {
  for (const n of [2, 3, 4, 5, 6]) it(`bot-only games finish and conserve cards (${n} players)`, () => {
    for (let g = 0; g < 60; g++) {
      const s = E.createGame(Array.from({ length: n }, (_, i) => `p${i}`), E.cryptoRng);
      let steps = 0;
      while (!s.winner && steps++ < 6000) {
        const id = s.players[s.cur]!.id, m = E.botMove(s, id, E.cryptoRng);
        const r = m.kind === "play" ? E.play(s, id, m.cardId, m.color, E.cryptoRng) : m.kind === "draw" ? E.draw(s, id, E.cryptoRng) : E.pass(s, id);
        expect(r.ok).toBe(true);
        expect(total(s)).toBe(108);
      }
      expect(s.winner).not.toBeNull();
    }
  });
  it("timeouts and leavers never stall or lose cards", () => {
    const s = E.createGame(["a", "b", "c", "d"], E.cryptoRng);
    for (let i = 0; i < 40; i++) { expect(E.timeout(s, E.cryptoRng).ok).toBe(true); expect(total(s)).toBe(108); }
    E.removePlayer(s, s.players[s.cur]!.id);
    expect(s.players).toHaveLength(3); expect(total(s)).toBe(108); expect(s.cur).toBeLessThan(3);
    E.removePlayer(s, s.players[0]!.id); E.removePlayer(s, s.players[0]!.id);
    expect(s.winner).not.toBeNull();
  });
  it("rejects illegal plays and plays out of turn", () => {
    const s = E.createGame(["a", "b"], E.cryptoRng), other = s.players[(s.cur + 1) % 2]!.id;
    expect(E.draw(s, other, E.cryptoRng).ok).toBe(false);
    expect(E.play(s, s.players[s.cur]!.id, "nope", "RED", E.cryptoRng).ok).toBe(false);
  });
});
