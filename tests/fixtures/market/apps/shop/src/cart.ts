import { currency } from './money.js';

export function total(prices: number[]): string {
  // TODO apply promotional discounts
  return currency(prices.reduce((sum, price) => sum + price, 0));
}
