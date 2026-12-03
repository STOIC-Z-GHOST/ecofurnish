// The one place that decides how the plastic figures are labelled.
//
// Every kg figure on the site comes from a number typed into the "Plastic
// diverted (kg)" box when a product is added or edited. Nobody weighs the
// plastic as part of an order. While the catalogue is sample content, the
// figures are sample figures, and the notes below say so.
//
// When the pieces and their weights are real and measured, set this to false
// and the notes drop the word "sample".
export const IMPACT_FIGURES_ARE_SAMPLE = true;

const SAMPLE = IMPACT_FIGURES_ARE_SAMPLE ? "Sample figures. " : "";

export const IMPACT_NOTES = {
  // Homepage "Our impact" cards.
  home: `${SAMPLE}Each piece has a plastic weight in kg that the shop types in when the piece is added. The first card adds those weights up for one of every piece in the collection.`,
  // One product page.
  product: `${SAMPLE}This is the plastic weight the shop typed in for this piece. It is not weighed per order.`,
  // The signed-in account banner.
  account: `${SAMPLE}Worked out as quantity times the plastic weight listed on each piece, over your paid orders that were not cancelled. It uses the weight listed today.`,
} as const;
