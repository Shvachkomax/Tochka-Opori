export function readFiniteWalletAmount(value) {
  if (value === null || value === undefined || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

export function readWalletBalance(wallet) {
  if (!wallet) return null;
  const total = readFiniteWalletAmount(wallet.balance_total);
  const available = readFiniteWalletAmount(wallet.available_credits);
  if (total === null || available === null) return null;
  return {
    total,
    available,
    reserved: readFiniteWalletAmount(wallet.reserved_credits),
  };
}
