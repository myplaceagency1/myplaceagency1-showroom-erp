/** سعر السنة بعد الخصم، متقرّب لأقرب جنيه */
export const annualPrice = (monthly: number | string, discount: number | string) =>
  Math.round((Number(monthly) * 12 * (100 - Number(discount))) / 100)
