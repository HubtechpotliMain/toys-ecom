import type { Metadata } from 'next';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Auth layout — full-page animated toys theme.
 * Floating toy emojis drift across a warm gradient backdrop.
 * The login card sits centred on top.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      {/* Gradient background */}
      <div
        className="absolute inset-0 -z-10"
        style={{
          background:
            'linear-gradient(135deg, #fff9c4 0%, #ffe082 25%, #ffccbc 50%, #f8bbd0 75%, #e1bee7 100%)',
        }}
      />

      {/* Floating toy emojis */}
      <div className="pointer-events-none absolute inset-0 -z-10 select-none overflow-hidden">
        {([
          { emoji: '🧸', size: 48, x: 5,  y: 8,  dur: 12, delay: 0   },
          { emoji: '🚂', size: 40, x: 88, y: 12, dur: 15, delay: 2   },
          { emoji: '🎮', size: 36, x: 20, y: 70, dur: 18, delay: 1   },
          { emoji: '🎯', size: 32, x: 75, y: 60, dur: 14, delay: 3   },
          { emoji: '🪀', size: 38, x: 50, y: 85, dur: 16, delay: 1.5 },
          { emoji: '🎲', size: 30, x: 10, y: 40, dur: 20, delay: 4   },
          { emoji: '🚀', size: 44, x: 92, y: 78, dur: 13, delay: 2.5 },
          { emoji: '🎪', size: 34, x: 60, y: 20, dur: 17, delay: 0.5 },
          { emoji: '🧩', size: 28, x: 35, y: 50, dur: 22, delay: 3.5 },
          { emoji: '🎠', size: 42, x: 80, y: 35, dur: 11, delay: 1   },
          { emoji: '🪁', size: 36, x: 3,  y: 88, dur: 19, delay: 5   },
          { emoji: '🎡', size: 50, x: 45, y: 5,  dur: 25, delay: 0   },
        ] as const).map(({ emoji, size, x, y, dur, delay }) => (
          <span
            key={emoji}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${y}%`,
              fontSize: size,
              lineHeight: 1,
              opacity: 0.55,
              animation: `kj-float ${dur}s ease-in-out ${delay}s infinite alternate`,
              willChange: 'transform',
            }}
          >
            {emoji}
          </span>
        ))}
      </div>

      {/* Keyframe injection */}
      <style>{`
        @keyframes kj-float {
          0%   { transform: translateY(0px) rotate(-4deg) scale(1); }
          50%  { transform: translateY(-18px) rotate(3deg) scale(1.06); }
          100% { transform: translateY(8px) rotate(-2deg) scale(0.97); }
        }
      `}</style>

      {/* Login card */}
      <div className="relative w-full max-w-md">{children}</div>
    </div>
  );
}
