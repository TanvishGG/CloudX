import { useEffect, useState } from 'react'
import Lenis from 'lenis'

export function usePageMotion(tour: boolean) {
  const [paused, pause] = useState(false)
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => pause(preference.matches)
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  // Keep touch, anchor navigation, keyboard scrolling and the tour native.
  useEffect(() => {
    if (paused || tour || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const scroll = new Lenis({ autoRaf: true, lerp: 0.16, stopInertiaOnNavigate: true })
    // Hand control back immediately when a wheel gesture is interrupted.
    const interrupt = () => {
      if (scroll.isScrolling === 'smooth') scroll.reset()
    }
    window.addEventListener('pointerdown', interrupt, { passive: true })
    window.addEventListener('keydown', interrupt)
    return () => {
      window.removeEventListener('pointerdown', interrupt)
      window.removeEventListener('keydown', interrupt)
      scroll.destroy()
    }
  }, [paused, tour])

  useEffect(() => {
    if (paused || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.classList.remove('waiting')
            observer.unobserve(entry.target)
          }
      },
      { rootMargin: '0px 0px -5% 0px' },
    )
    // Only stage elements that are off screen. Content stays visible without JS,
    // on initial deep links, and when a browser restores a scroll position.
    const targets = Array.from(
      document.querySelectorAll('.reveal, .reading section, .faq details'),
    ).filter((el) => el.getBoundingClientRect().top >= innerHeight)
    for (const el of targets) {
      el.classList.add('waiting')
      observer.observe(el)
    }
    return () => {
      observer.disconnect()
      for (const el of targets) el.classList.remove('waiting')
    }
  }, [paused])

  useEffect(() => {
    const progress = document.querySelector<HTMLElement>('.page-progress')
    const sections = Array.from(document.querySelectorAll<HTMLElement>('.reading section'))
    const links = document.querySelectorAll('.reading aside a[href^="#"]')
    let current = -1
    let frame = 0
    function draw() {
      frame = 0
      const range = document.documentElement.scrollHeight - innerHeight
      const fraction = range > 0 ? Math.max(0, Math.min(1, scrollY / range)) : 0
      const active = sections.findLastIndex(
        (section) => section.getBoundingClientRect().top < Math.min(180, innerHeight * 0.25),
      )
      if (progress) progress.style.transform = 'scaleX(' + fraction + ')'
      if (current !== active) {
        links[current]?.removeAttribute('aria-current')
        links[active]?.setAttribute('aria-current', 'location')
        current = active
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const resize = new ResizeObserver(schedule)
    resize.observe(document.body)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    draw()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [])
  return { paused, pause }
}
