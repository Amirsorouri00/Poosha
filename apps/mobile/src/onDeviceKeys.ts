// The phone models' label order, as in scripts/agents/common.py (B3 has no labels file of its own).
export const CATEGORY_KEYS = ['top', 'bottom', 'dress', 'layer', 'shoes', 'bag', 'accessory', 'jewelry', 'not_clothing'] as const;
export const COLOR_KEYS = ['black', 'white', 'cream', 'beige', 'grey', 'navy', 'brown', 'denim', 'olive', 'burgundy', 'red', 'pink',
  'green', 'blue', 'yellow', 'orange', 'purple'] as const;

/** A1 detector classes, in training order (scripts/agents/train_a1_detector.py). */
export const DETECT_KEYS = ['top', 'bottom', 'dress', 'layer', 'shoes', 'bag', 'accessory'] as const;
