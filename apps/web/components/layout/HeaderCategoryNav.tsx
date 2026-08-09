'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'

const MARKETPLACE_CATEGORIES = [
  { href: '/products?category=baby-toys', label: 'Baby Toys' },
  { href: '/products?category=kids-toys', label: 'Kids Toys' },
  { href: '/products?category=dolls', label: 'Dolls' },
  { href: '/products?category=action-figures', label: 'Action Figures' },
  { href: '/products?category=remote-control', label: 'Remote Control' },
  { href: '/products?category=educational', label: 'Educational' },
  { href: '/products?category=outdoor', label: 'Outdoor' },
  { href: '/products?category=games-puzzles', label: 'Games' },
  { href: '/products?category=vehicles', label: 'Vehicles' },
  { href: '/products?category=pretend-play', label: 'Pretend Play' },
  { href: '/products?category=collectibles', label: 'Collectibles' },
  { href: '/products?category=party-gifts', label: 'Party & Gifts' },
  { href: '/products?sort=discount', label: 'Offers', isSpecial: true }
]

export function HeaderCategoryNav() {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const getIsActive = (href: string) => {
    // If pathname doesn't match base, not active
    const [path, query] = href.split('?')
    if (pathname !== path) return false
    
    // If there's a query in href, check if it matches exactly
    if (query && searchParams) {
      const hrefParams = new URLSearchParams(query)
      let allMatch = true
      hrefParams.forEach((val, key) => {
        if (searchParams.get(key) !== val) {
          allMatch = false
        }
      })
      return allMatch
    }

    return true
  }

  return (
    <nav 
      aria-label="Shop by category"
      className="hidden lg:block h-[var(--kj-mp-header-h2)] bg-surface-snow border-b border-border/40"
    >
      <div className="mp-container h-full flex items-center overflow-x-auto mp-scroll-hidden gap-0">
        {MARKETPLACE_CATEGORIES.map((category) => {
          const isActive = getIsActive(category.href)
          
          return (
            <Link
              key={category.label}
              href={category.href}
              className={cn(
                "h-full flex items-center px-mp-7 py-mp-6 text-mp-md whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500",
                category.isSpecial 
                  ? "text-ember-500 font-semibold"
                  : "font-medium text-surface-ink-muted hover:text-surface-ink hover:border-b-2 hover:border-spark-500",
                isActive && !category.isSpecial && "text-surface-ink font-semibold border-b-2 border-spark-500",
                !isActive && !category.isSpecial && "border-b-2 border-transparent"
              )}
            >
              {category.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
