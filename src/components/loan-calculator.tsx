'use client'

import { useT } from '@/components/i18n-client'
import { useMemo, useState } from 'react'

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(n || 0))

type Result = {
  financed: number
  installment: number
  totalInterest: number
  adminFees: number
  insuranceTotal: number
  totalPaid: number
  effectiveRate: number
  schedule: { year: number; principal: number; interest: number; balance: number }[]
}

function calc(price: number, down: number, months: number, rate: number, method: 'flat' | 'reducing', adminPct: number, insurancePct: number): Result | null {
  const financed = price - down
  if (!(financed > 0) || !(months > 0) || rate < 0) return null
  const r = rate / 100 / 12
  let installment: number
  if (method === 'flat') {
    installment = (financed + financed * (rate / 100) * (months / 12)) / months
  } else {
    installment = r === 0 ? financed / months : (financed * r) / (1 - Math.pow(1 + r, -months))
  }
  const totalInterest = installment * months - financed
  const adminFees = (financed * adminPct) / 100
  const insuranceTotal = (price * insurancePct) / 100 * Math.ceil(months / 12)

  // المعدل الفعلي: الفايدة السنوية الحقيقية على الرصيد المتبقي
  let lo = 0
  let hi = 1
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2
    const pv = mid === 0 ? installment * months : (installment * (1 - Math.pow(1 + mid, -months))) / mid
    if (pv > financed) lo = mid
    else hi = mid
  }
  const effMonthly = (lo + hi) / 2

  const schedule: Result['schedule'] = []
  let balance = financed
  for (let y = 1; y <= Math.ceil(months / 12); y++) {
    let principal = 0
    let interest = 0
    for (let m = 0; m < 12 && (y - 1) * 12 + m < months; m++) {
      const i = balance * effMonthly
      interest += i
      principal += installment - i
      balance -= installment - i
    }
    schedule.push({ year: y, principal, interest, balance: Math.max(balance, 0) })
  }

  return {
    financed,
    installment,
    totalInterest,
    adminFees,
    insuranceTotal,
    totalPaid: down + installment * months + adminFees + insuranceTotal,
    effectiveRate: effMonthly * 12 * 100,
    schedule,
  }
}

const field = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600'

export function LoanCalculator({ initialPrice }: { initialPrice?: number }) {
  const t = useT()
  const [price, setPrice] = useState(initialPrice || 1000000)
  const [downPct, setDownPct] = useState(30)
  const [months, setMonths] = useState(60)
  const [rate, setRate] = useState(18)
  const [method, setMethod] = useState<'flat' | 'reducing'>('flat')
  const [adminPct, setAdminPct] = useState(1)
  const [insurancePct, setInsurancePct] = useState(0)
  const down = Math.round((price * downPct) / 100)
  const res = useMemo(() => calc(price, down, months, rate, method, adminPct, insurancePct), [price, down, months, rate, method, adminPct, insurancePct])

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 xl:col-span-2 print:hidden">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">{t('سعر العربية')}</span>
          <input type="number" min={0} step={1000} value={price} onChange={(e) => setPrice(Number(e.target.value))} className={field} />
        </label>
        <label className="block">
          <span className="mb-1 flex justify-between text-sm font-medium text-gray-700">
            <span>{t('المقدم')}</span>
            <span className="text-gray-500">
              {downPct}% = {fmt(down)}
            </span>
          </span>
          <input type="range" min={0} max={90} step={5} value={downPct} onChange={(e) => setDownPct(Number(e.target.value))} className="w-full" />
        </label>
        <label className="block">
          <span className="mb-1 flex justify-between text-sm font-medium text-gray-700">
            <span>{t('المدة')}</span>
            <span className="text-gray-500">
              {months} {t('شهر (')}{(months / 12).toLocaleString('en', { maximumFractionDigits: 1 })} {t('سنة)')}
            </span>
          </span>
          <input type="range" min={6} max={96} step={6} value={months} onChange={(e) => setMonths(Number(e.target.value))} className="w-full" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">{t('الفايدة السنوية %')}</span>
            <input type="number" min={0} step={0.25} value={rate} onChange={(e) => setRate(Number(e.target.value))} className={field} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">{t('نوع الفايدة')}</span>
            <select value={method} onChange={(e) => setMethod(e.target.value as 'flat' | 'reducing')} className={field}>
              <option value="flat">{t('ثابتة على أصل المبلغ')}</option>
              <option value="reducing">{t('متناقصة على الرصيد')}</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">{t('مصاريف إدارية %')}</span>
            <input type="number" min={0} step={0.25} value={adminPct} onChange={(e) => setAdminPct(Number(e.target.value))} className={field} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">{t('تأمين سنوي %')}</span>
            <input type="number" min={0} step={0.25} value={insurancePct} onChange={(e) => setInsurancePct(Number(e.target.value))} className={field} />
          </label>
        </div>
        <p className="text-xs text-gray-500">
          {t('أغلب البنوك وشركات التقسيط في مصر بتعلن عن فايدة ثابتة على أصل المبلغ. اتأكد من نوع الفايدة ونسبتها من جهة التمويل نفسها قبل ما تعرض الرقم على العميل.')}
        </p>
      </section>

      <section className="space-y-4 xl:col-span-3">
        {res ? (
          <>
            <div className="rounded-xl border-2 border-brand-600 bg-brand-50 p-6 text-center">
              <div className="text-sm text-brand-700">{t('القسط الشهري')}</div>
              <div className="mt-1 text-4xl font-bold tabular-nums">{fmt(res.installment)}</div>
              <div className="mt-1 text-sm text-gray-600">{t('لمدة')} {months} {t('شهر')}</div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                [t('المقدم'), down],
                [t('مبلغ التمويل'), res.financed],
                [t('إجمالي الفوايد'), res.totalInterest],
                [t('المصاريف الإدارية'), res.adminFees],
                [t('التأمين طول المدة'), res.insuranceTotal],
                [t('إجمالي اللي العميل هيدفعه'), res.totalPaid],
              ].map(([label, v]) => (
                <div key={label as string} className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-4 py-3">
                  <span className="text-sm text-gray-600">{label}</span>
                  <span className="font-semibold tabular-nums">{fmt(v as number)}</span>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {t('الفايدة الفعلية على الرصيد المتبقي:')}{' '}
              <span className="font-semibold">{res.effectiveRate.toLocaleString('en', { maximumFractionDigits: 1 })}%</span> {t('سنويًا')}
              {method === 'flat' && t(' (أعلى من المعلنة، لأن الفايدة الثابتة بتتحسب على المبلغ كله طول المدة)')}
            </div>
            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white p-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-start text-gray-500">
                    <th className="px-3 py-2 text-start font-medium">{t('السنة')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('من أصل المبلغ')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('فوايد')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('الباقي')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {res.schedule.map((s) => (
                    <tr key={s.year}>
                      <td className="px-3 py-2">{s.year}</td>
                      <td className="px-3 py-2 tabular-nums">{fmt(s.principal)}</td>
                      <td className="px-3 py-2 tabular-nums">{fmt(s.interest)}</td>
                      <td className="px-3 py-2 tabular-nums">{fmt(s.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button onClick={() => window.print()} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold print:hidden">
              {t('طباعة للعميل')}
            </button>
          </>
        ) : (
          <p className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-500">{t('المقدم لازم يكون أقل من سعر العربية.')}</p>
        )}
      </section>
    </div>
  )
}
