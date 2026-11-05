import { z } from "zod";

export const GAME_MODES = ["classic", "no-mercy", "all-wild", "flip", "flex", "dare", "party", "teams"] as const;
export const GameMode = z.enum(GAME_MODES);
export type GameMode = z.infer<typeof GameMode>;

export const CARD_COLORS = ["RED", "YELLOW", "GREEN", "BLUE", "PINK", "TEAL", "ORANGE", "PURPLE"] as const;
export const CardColor = z.enum(CARD_COLORS);
export type CardColor = z.infer<typeof CardColor>;

/** Every colour also has a shape, so colour is never the only signal. */
export const COLOR_SYMBOL: Record<CardColor, string> = {
  RED: "diamond", YELLOW: "triangle", GREEN: "circle", BLUE: "square",
  PINK: "cross", TEAL: "hexagon", ORANGE: "star", PURPLE: "crescent",
};

export const CARD_CATEGORIES = ["NUMBER", "COLORED_ACTION", "WILD", "WILD_ACTION", "FLEX", "POWER",
  "DOUBLE_SIDED", "REFERENCE", "TABLE_COMPONENT"] as const;
export const CardCategory = z.enum(CARD_CATEGORIES);
export type CardCategory = z.infer<typeof CardCategory>;

/** REFERENCE and TABLE_COMPONENT must never be dealt. DeckManager must filter with this, and deck validation asserts it. */
export const isPlayableCategory = (c: CardCategory) => c !== "REFERENCE" && c !== "TABLE_COMPONENT";

const Face = z.object({
  color: CardColor.nullable(),
  value: z.number().int().min(0).max(9).nullable(),
  action: z.string().min(1).nullable(),
});
export type CardFace = z.infer<typeof Face>;

/** One entry in /game-data/<mode>/*.json. A Flip card is ONE definition with two faces, never two cards. */
export const CardDefinition = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  mode: GameMode,
  category: CardCategory,
  color: CardColor.nullable().default(null),
  value: z.number().int().min(0).max(9).nullable().default(null),
  action: z.string().min(1).nullable().default(null),
  face: Face.optional(),
  alternateFace: Face.optional(),
  quantity: z.number().int().min(1),
  isWild: z.boolean().default(false),
  isAction: z.boolean().default(false),
  isDoubleSided: z.boolean().default(false),
  metadata: z.record(z.unknown()).default({}),
}).superRefine((c, ctx) => {
  const bad = (message: string) => ctx.addIssue({ code: "custom", message });
  if (c.isDoubleSided !== (c.category === "DOUBLE_SIDED")) bad("isDoubleSided must match category DOUBLE_SIDED");
  if (c.isDoubleSided && !(c.face && c.alternateFace)) bad("double-sided cards need face and alternateFace");
  if (c.category === "NUMBER" && (c.value === null || c.color === null)) bad("NUMBER needs color and value");
  if (!c.isDoubleSided && c.isWild && c.color !== null) bad("wild cards have no printed color");
});
export type CardDefinition = z.infer<typeof CardDefinition>;

/** A physical card in play. Hidden cards are never serialised with a defId. */
export interface CardInstance { id: string; defId: string }
