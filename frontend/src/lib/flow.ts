import type {
  Challenge,
  Nudge,
  ReturnDecision,
  ReturnReason,
  RiskResult,
  StateChange,
} from "@/lib/api";

/** Everything the UI has learned about one order during this session. */
export interface OrderFlow {
  risk?: RiskResult;
  nudge?: Nudge;
  paid?: StateChange;
  returnReason?: ReturnReason;
  challenge?: Challenge;
  decision?: ReturnDecision;
  override?: StateChange;
}

/** Demo photo sets shipped in /public/samples (synthetic, generated for the demo). */
export const SAMPLE_PHOTOS: Record<string, { whole: string; tag: (gesture: string) => string }> = {
  "PO-0402": { whole: "/samples/PO-0402_whole.jpg", tag: () => "/samples/PO-0402_tag.jpg" },
  "PO-0403": { whole: "/samples/PO-0403_whole.jpg", tag: () => "/samples/PO-0403_tag.jpg" },
  "PO-0404": {
    whole: "/samples/PO-0404_whole.jpg",
    tag: (g) => `/samples/PO-0404_tag_${g}.jpg`,
  },
};
