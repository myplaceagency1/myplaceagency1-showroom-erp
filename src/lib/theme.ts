import { cache } from 'react'
import { cookies } from 'next/headers'

export type Theme = 'light' | 'dark' | 'system'

export const getTheme = cache(async (): Promise<Theme> => {
  const v = (await cookies()).get('theme')?.value
  return v === 'dark' || v === 'system' ? v : 'light'
})

/** بيتنفذ قبل ما الصفحة تترسم عشان مفيش وميض أبيض في الوضع الداكن */
export const themeScript = `(function(){try{
var m=document.cookie.match(/(?:^|; )theme=(\\w+)/);var t=m?m[1]:'light';
var q=window.matchMedia('(prefers-color-scheme: dark)');var r=document.documentElement;
function a(){var d=t==='dark'||(t==='system'&&q.matches);r.classList.toggle('dark',d);}
a();q.addEventListener&&q.addEventListener('change',function(){if(t==='system')a();});
window.__setTheme=function(n){t=n;document.cookie='theme='+n+'; path=/; max-age=31536000; samesite=lax';a();};
window.addEventListener('beforeprint',function(){r.classList.remove('dark');});
window.addEventListener('afterprint',a);
}catch(e){}})();`
