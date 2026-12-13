import { getLang } from '@/lib/i18n'
import { setLang } from '@/lib/lang-action'

export async function LangSwitch({ className = '' }: { className?: string }) {
  const lang = await getLang()
  return (
    <form action={setLang} className={className}>
      <input type="hidden" name="lang" value={lang === 'ar' ? 'en' : 'ar'} />
      <button className="w-full rounded-lg px-3 py-2 text-start text-sm text-gray-600 hover:bg-gray-100">
        {lang === 'ar' ? 'English' : 'العربية'}
      </button>
    </form>
  )
}
