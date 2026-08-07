import { cn } from '@/lib/utils'

interface Props {
  /** `double` marks the leading/trailing rule of a line of bars — its two
   *  strokes stay a fixed, tight gap apart regardless of surrounding chord
   *  spacing, so it reads as one "double bar" mark rather than two separate
   *  single bars. */
  variant?: 'single' | 'double'
  className?: string
}

/** A bar boundary, drawn as a real vertical rule rather than a `|`/`||` text
 *  glyph. `self-stretch` (inside a flex row with `items-stretch`) is what
 *  gives it height: it fills the row's own line box instead of sitting at a
 *  font's cap-height, which is what makes it read as taller/more prominent
 *  than the character it replaces. */
export default function BarSeparator({ variant = 'single', className }: Props) {
  // Opacity softens the accent against the readout background rather than
  // reaching for a separate, more muted color — it blends correctly in both
  // themes for free, since it composites against whatever's behind it.
  // Dark mode's `--signal` is both lighter and more saturated than light
  // mode's, so it needs a lower opacity to read equally soft.
  const rule = <span className="inline-block w-[1.5px] self-stretch bg-signal/60 dark:bg-signal/35" />
  return (
    <span className={cn('inline-flex items-stretch self-stretch mx-1.5', className)} aria-hidden>
      {rule}
      {variant === 'double' && <span className="inline-block w-[3px]" />}
      {variant === 'double' && rule}
    </span>
  )
}
