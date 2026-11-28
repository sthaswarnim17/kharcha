// en-IN grouping is the Nepali convention: 1,23,456.
const exact = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** An amount as it was logged: "Rs 170", "Rs 1,200", "Rs 150.5". */
export const rs = (n: number) => `Rs ${exact.format(n)}`;

/** A computed figure rounded to whole rupees: "Rs 307". Never shows "-0". */
export const rsWhole = (n: number) => `Rs ${whole.format(Math.round(n) + 0)}`;

/** A bare number with grouping, for places that already say "Rs". */
export const num = (n: number) => exact.format(n);
