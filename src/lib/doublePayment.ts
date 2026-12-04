// QPay payments on an invoice other than the one that opened the request's access.
// `acceptedPaymentId` is the payment the request was approved with (null when it was approved
// without a QPay payment, e.g. by an admin) — every other PAID row is money to refund.
export function extraPayments<T extends { paymentId: string }>(paid: T[], acceptedPaymentId: string | null): T[] {
  return paid.filter((p) => p.paymentId !== acceptedPaymentId);
}
