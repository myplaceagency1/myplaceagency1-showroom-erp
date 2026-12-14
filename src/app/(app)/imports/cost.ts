export type ImportCosts = {
  purchase_price_fc: number | null
  fx_rate: number | null
  shipping_cost: number | null
  customs_cost: number | null
  clearance_cost: number | null
  other_costs: number | null
  sale_price: number | null
}
/** التكلفة الكلية بالجنيه والربح المتوقع */
export function importTotals(o: ImportCosts) {
  const purchase = Number(o.purchase_price_fc ?? 0) * Number(o.fx_rate ?? (o.purchase_price_fc ? 1 : 0))
  const total = purchase + Number(o.shipping_cost ?? 0) + Number(o.customs_cost ?? 0) + Number(o.clearance_cost ?? 0) + Number(o.other_costs ?? 0)
  return { purchase, total, profit: o.sale_price ? Number(o.sale_price) - total : null }
}
