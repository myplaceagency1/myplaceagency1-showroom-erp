export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-2xl font-bold">سيستم المعارض</div>
          <div className="mt-1 text-sm text-gray-500">المخزون والحسابات والمبيعات في مكان واحد</div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-6">{children}</div>
      </div>
    </main>
  )
}
