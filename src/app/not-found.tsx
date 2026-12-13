import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-2xl font-bold">الصفحة دي مش موجودة</h1>
      <p className="text-sm text-gray-500">يمكن الرابط غلط، أو البيان ده تبع معرض تاني.</p>
      <Link href="/dashboard" className="font-semibold text-brand-700">
        رجوع للوحة التحكم
      </Link>
    </main>
  )
}
