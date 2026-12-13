'use client'

import { useEffect } from 'react'

/**
 * كل حركات الصفحة التعريفية: نور بيتبع الماوس، ميل الكروت، أزرار مغناطيس، ظهور مع النزول،
 * عدّاد الأرقام، العربية اللي بتمشي على الطريق، وساعة "يوم في معرضك".
 * الصفحة نفسها بتترسم على السيرفر وده بيضيف الحركة بس.
 */
export function LandingMotion() {
  useEffect(() => {
    const root = document.documentElement
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const fine = matchMedia('(pointer: fine)').matches
    root.classList.add('lp-motion')
    const off: (() => void)[] = []
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, ev: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(ev, fn as EventListener, { passive: true })
      off.push(() => el.removeEventListener(ev, fn as EventListener))
    }
    const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s))

    // ١) نور بيمشي ورا الماوس على أي كارت
    for (const el of $$('[data-spot]')) {
      on(el, 'pointermove', (e) => {
        const r = el.getBoundingClientRect()
        el.style.setProperty('--mx', `${e.clientX - r.left}px`)
        el.style.setProperty('--my', `${e.clientY - r.top}px`)
      })
    }

    // ٢) المسرح: الكشاف والعربية والفانوس بيتحركوا مع الماوس بنعومة
    const stage = document.querySelector<HTMLElement>('[data-stage]')
    const hero = stage
    let tx = 0.5,
      ty = 0.4,
      cx = 0.5,
      cy = 0.4,
      raf = 0
    const loop = () => {
      cx += (tx - cx) * 0.08
      cy += (ty - cy) * 0.08
      if (stage) {
        stage.style.setProperty('--sx', cx.toFixed(4))
        stage.style.setProperty('--sy', cy.toFixed(4))
      }
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(loop) : 0
    }
    if (stage && hero && !reduce) {
      on(hero, 'pointermove', (e) => {
        const r = hero.getBoundingClientRect()
        tx = (e.clientX - r.left) / r.width
        ty = (e.clientY - r.top) / r.height
        if (!raf) raf = requestAnimationFrame(loop)
      })
      on(hero, 'pointerleave', () => {
        tx = 0.5
        ty = 0.4
        if (!raf) raf = requestAnimationFrame(loop)
      })
    }

    // ٣) تغيير لون العربية
    for (const b of $$('[data-paint]')) {
      b.addEventListener('click', () => {
        const [p1, p2, hi] = b.dataset.paint!.split(',')
        const target = document.querySelector<HTMLElement>(b.dataset.target ?? '[data-stage]')
        target?.style.setProperty('--paint-1', p1)
        target?.style.setProperty('--paint-2', p2)
        target?.style.setProperty('--paint-hi', hi)
        for (const o of $$('[data-paint]')) o.setAttribute('aria-pressed', String(o === b))
        const label = document.querySelector('[data-paint-label]')
        if (label) label.textContent = b.getAttribute('title')
      })
    }

    // ٤) ميل ثلاثي الأبعاد مع لمعة
    if (fine && !reduce) {
      for (const el of $$('[data-tilt]')) {
        const max = Number(el.dataset.tilt || 8)
        on(el, 'pointermove', (e) => {
          const r = el.getBoundingClientRect()
          const px = (e.clientX - r.left) / r.width
          const py = (e.clientY - r.top) / r.height
          el.style.transform = `perspective(1100px) rotateX(${(0.5 - py) * max}deg) rotateY(${(px - 0.5) * max}deg)`
          el.style.setProperty('--gx', `${px * 100}%`)
          el.style.setProperty('--gy', `${py * 100}%`)
        })
        on(el, 'pointerleave', () => {
          el.style.transform = ''
        })
      }

      // ٥) أزرار مغناطيس
      for (const el of $$('[data-magnet]')) {
        on(el, 'pointermove', (e) => {
          const r = el.getBoundingClientRect()
          const x = e.clientX - r.left - r.width / 2
          const y = e.clientY - r.top - r.height / 2
          el.style.transform = `translate(${x * 0.25}px, ${y * 0.35}px)`
        })
        on(el, 'pointerleave', () => {
          el.style.transform = ''
        })
      }
    }

    // ٦) الظهور مع النزول + عدّاد الأرقام
    const count = (el: HTMLElement) => {
      const end = Number(el.dataset.count)
      if (reduce || !end) return
      const t0 = performance.now()
      const dur = 1200
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / dur)
        el.textContent = String(Math.round(end * (1 - Math.pow(1 - k, 3))))
        if (k < 1) requestAnimationFrame(step)
      }
      el.textContent = '0'
      requestAnimationFrame(step)
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue
          const el = en.target as HTMLElement
          el.classList.add('is-in')
          if (el.dataset.count) count(el)
          io.unobserve(el)
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    )
    for (const el of $$('[data-reveal], [data-count]')) io.observe(el)
    off.push(() => io.disconnect())

    // ٧) حاجات مربوطة بالنزول: لف العجل، العربية على الطريق، ساعة اليوم
    const roads = $$('[data-road]')
    const day = document.querySelector<HTMLElement>('[data-day]')
    const steps = day ? Array.from(day.querySelectorAll<HTMLElement>('[data-time]')) : []
    const clock = document.querySelector<HTMLElement>('[data-clock]')
    const clockWho = document.querySelector<HTMLElement>('[data-clock-who]')
    let sraf = 0
    const onScroll = () => {
      sraf = 0
      const vh = innerHeight
      if (stage) stage.style.setProperty('--wheel', `${scrollY * 0.6}deg`)
      for (const r of roads) {
        const b = r.getBoundingClientRect()
        const p = Math.min(1, Math.max(0, (vh * 0.8 - b.top) / (vh * 0.65)))
        r.style.setProperty('--p', p.toFixed(4))
        r.style.setProperty('--wheel', `${p * 900}deg`)
      }
      if (day) {
        const b = day.getBoundingClientRect()
        const p = Math.min(1, Math.max(0, (vh * 0.55 - b.top) / b.height))
        day.style.setProperty('--p', p.toFixed(4))
        let active = steps[0]
        for (const s of steps) if (s.getBoundingClientRect().top < vh * 0.55) active = s
        for (const s of steps) s.toggleAttribute('data-active', s === active)
        if (clock && active && clock.textContent !== active.dataset.time) {
          clock.textContent = active.dataset.time!
          if (clockWho) clockWho.textContent = active.dataset.who ?? ''
          clock.animate?.([{ opacity: 0.3, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260 })
        }
      }
    }
    on(window, 'scroll', () => {
      if (!sraf) sraf = requestAnimationFrame(onScroll)
    })
    on(window, 'resize', () => onScroll())
    onScroll()

    return () => {
      off.forEach((f) => f())
      cancelAnimationFrame(raf)
      root.classList.remove('lp-motion')
    }
  }, [])
  return null
}
