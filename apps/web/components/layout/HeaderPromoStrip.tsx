import { Truck, Tag, CreditCard, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'

const PROMO_ITEMS = [
  { icon: Truck, text: 'Free Shipping on ₹999+' },
  { icon: Tag, text: 'New User Offers' },
  { icon: CreditCard, text: 'Cash on Delivery' },
  { icon: RotateCcw, text: 'Easy Returns' },
]

export function HeaderPromoStrip() {
  return (
    <div className="h-[var(--kj-mp-header-h3)] bg-surface-mist text-surface-ink-muted w-full">
      <div className="mp-container h-full flex items-center justify-start lg:justify-center overflow-x-auto mp-scroll-hidden gap-4 lg:gap-6 px-4 lg:px-0">
        {PROMO_ITEMS.map((item, index) => {
          const Icon = item.icon
          return (
            <div key={index} className="inline-flex items-center gap-4 lg:gap-6 flex-shrink-0">
              <div className="inline-flex items-center gap-mp-3 text-mp-xs font-medium whitespace-nowrap">
                <Icon className="h-3 w-3" />
                <span>{item.text}</span>
              </div>
              {index < PROMO_ITEMS.length - 1 && (
                <span className="hidden lg:inline-flex text-surface-ink-muted/50">•</span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
