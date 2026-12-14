const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const currency = (amount: number) => usd.format(amount);
