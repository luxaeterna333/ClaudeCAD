interface IconProps {
  d: string
  size?: number
  sw?: number
  color?: string
  className?: string
}

export function Icon({ d, size = 14, sw = 1.5, color, className }: IconProps) {
  return (
    <svg
      width={size} height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke={color ?? 'currentColor'}
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={d} />
    </svg>
  )
}
