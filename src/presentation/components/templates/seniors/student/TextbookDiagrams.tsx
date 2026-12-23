"use client";

/**
 * Clean offline-safe labeled SVG diagrams aligned with Class 10 NCERT & KSEEB textbooks.
 */

export function TrianglesClassificationDiagram({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`w-full space-y-3 ${compact ? "text-[10px]" : "text-xs"}`}>
      <p className="text-center font-bold uppercase tracking-wider text-slate-600">
        Classification by Sides (NCERT / KSEEB)
      </p>
      <div className="grid grid-cols-3 gap-2">
        {/* Equilateral */}
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2">
          <svg viewBox="0 0 120 100" className="h-20 w-full" aria-label="Equilateral triangle">
            <polygon points="60,12 18,84 102,84" fill="#DBEAFE" stroke="#2563EB" strokeWidth="2.5" />
            <line x1="35" y1="45" x2="43" y2="50" stroke="#1D4ED8" strokeWidth="2" />
            <line x1="85" y1="45" x2="77" y2="50" stroke="#1D4ED8" strokeWidth="2" />
            <line x1="60" y1="79" x2="60" y2="89" stroke="#1D4ED8" strokeWidth="2" />
            <text x="60" y="34" textAnchor="middle" fontSize="9" fill="#1E3A8A" fontWeight="700">60°</text>
            <text x="34" y="79" textAnchor="middle" fontSize="9" fill="#1E3A8A" fontWeight="700">60°</text>
            <text x="86" y="79" textAnchor="middle" fontSize="9" fill="#1E3A8A" fontWeight="700">60°</text>
          </svg>
          <span className="mt-1 font-bold text-slate-900">Equilateral</span>
          <span className="text-[10px] text-slate-500">All 3 sides equal</span>
        </div>

        {/* Isosceles */}
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2">
          <svg viewBox="0 0 120 100" className="h-20 w-full" aria-label="Isosceles triangle">
            <polygon points="60,10 26,84 94,84" fill="#DCFCE7" stroke="#059669" strokeWidth="2.5" />
            <line x1="39" y1="44" x2="47" y2="49" stroke="#047857" strokeWidth="2" />
            <line x1="81" y1="44" x2="73" y2="49" stroke="#047857" strokeWidth="2" />
            <text x="38" y="78" textAnchor="middle" fontSize="9" fill="#065F46" fontWeight="700">θ</text>
            <text x="82" y="78" textAnchor="middle" fontSize="9" fill="#065F46" fontWeight="700">θ</text>
            <text x="60" y="96" textAnchor="middle" fontSize="8" fill="#065F46">a = b ≠ c</text>
          </svg>
          <span className="mt-1 font-bold text-slate-900">Isosceles</span>
          <span className="text-[10px] text-slate-500">2 equal sides</span>
        </div>

        {/* Scalene */}
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2">
          <svg viewBox="0 0 120 100" className="h-20 w-full" aria-label="Scalene triangle">
            <polygon points="42,14 14,84 106,84" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
            <text x="60" y="96" textAnchor="middle" fontSize="8" fill="#92400E">a ≠ b ≠ c</text>
          </svg>
          <span className="mt-1 font-bold text-slate-900">Scalene</span>
          <span className="text-[10px] text-slate-500">All sides different</span>
        </div>
      </div>

      <p className="pt-1 text-center font-bold uppercase tracking-wider text-slate-600">
        Classification by Angles
      </p>
      <div className="grid grid-cols-3 gap-2">
        {/* Acute */}
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2">
          <svg viewBox="0 0 120 100" className="h-20 w-full" aria-label="Acute-angled triangle">
            <polygon points="56,14 18,84 102,84" fill="#EDE9FE" stroke="#7C3AED" strokeWidth="2.5" />
            <text x="56" y="37" textAnchor="middle" fontSize="9" fill="#5B21B6" fontWeight="700">&lt;90°</text>
            <text x="60" y="96" textAnchor="middle" fontSize="8" fill="#5B21B6">All angles &lt; 90°</text>
          </svg>
          <span className="mt-1 font-bold text-slate-900">Acute</span>
          <span className="text-[10px] text-slate-500">3 acute angles</span>
        </div>

        {/* Right */}
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2">
          <svg viewBox="0 0 120 100" className="h-20 w-full" aria-label="Right-angled triangle">
            <polygon points="24,14 24,84 102,84" fill="#FFE4E6" stroke="#E11D48" strokeWidth="2.5" />
            <rect x="24" y="72" width="12" height="12" fill="none" stroke="#BE123C" strokeWidth="2" />
            <text x="45" y="70" fontSize="9" fill="#9F1239" fontWeight="700">90°</text>
            <text x="64" y="96" textAnchor="middle" fontSize="8" fill="#9F1239">a² + b² = c²</text>
          </svg>
          <span className="mt-1 font-bold text-slate-900">Right</span>
          <span className="text-[10px] text-slate-500">One 90° angle</span>
        </div>

        {/* Obtuse */}
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2">
          <svg viewBox="0 0 120 100" className="h-20 w-full" aria-label="Obtuse-angled triangle">
            <polygon points="16,28 42,84 108,84" fill="#CFFAFE" stroke="#0891B2" strokeWidth="2.5" />
            <text x="53" y="76" fontSize="9" fill="#155E75" fontWeight="700">&gt;90°</text>
            <text x="60" y="96" textAnchor="middle" fontSize="8" fill="#155E75">1 angle &gt; 90°</text>
          </svg>
          <span className="mt-1 font-bold text-slate-900">Obtuse</span>
          <span className="text-[10px] text-slate-500">One angle &gt; 90°</span>
        </div>
      </div>
    </div>
  );
}

export function BptThalesDiagram() {
  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4">
      <svg viewBox="0 0 260 180" className="h-44 w-full max-w-[260px]" aria-label="Basic Proportionality Theorem diagram">
        <polygon points="130,18 30,156 230,156" fill="#EFF6FF" stroke="#1D4ED8" strokeWidth="2.5" />
        <line x1="80" y1="87" x2="180" y2="87" stroke="#E11D48" strokeWidth="2.5" />
        <text x="130" y="13" textAnchor="middle" fontSize="13" fontWeight="700" fill="#1E3A8A">A</text>
        <text x="20" y="164" textAnchor="middle" fontSize="13" fontWeight="700" fill="#1E3A8A">B</text>
        <text x="240" y="164" textAnchor="middle" fontSize="13" fontWeight="700" fill="#1E3A8A">C</text>
        <text x="68" y="84" textAnchor="end" fontSize="12" fontWeight="700" fill="#BE123C">D</text>
        <text x="192" y="84" textAnchor="start" fontSize="12" fontWeight="700" fill="#BE123C">E</text>
        <text x="130" y="102" textAnchor="middle" fontSize="10" fontWeight="600" fill="#BE123C">DE ∥ BC</text>
        <text x="130" y="173" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1E293B">AD / DB = AE / EC</text>
      </svg>
      <p className="mt-1 text-xs font-semibold text-slate-600">
        Theorem 6.1 — Basic Proportionality Theorem (Thales’ Theorem)
      </p>
    </div>
  );
}

export function QuadraticDiscriminantDiagram() {
  return (
    <div className="grid w-full grid-cols-3 gap-2">
      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2">
        <svg viewBox="0 0 110 90" className="h-20 w-full" aria-label="D greater than 0">
          <line x1="8" y1="62" x2="102" y2="62" stroke="#94A3B8" strokeWidth="1.5" />
          <path d="M20,16 Q55,100 90,16" fill="none" stroke="#059669" strokeWidth="2.5" />
          <circle cx="38" cy="62" r="3.5" fill="#059669" />
          <circle cx="72" cy="62" r="3.5" fill="#059669" />
        </svg>
        <span className="text-[11px] font-bold text-emerald-700">D &gt; 0</span>
        <span className="text-[10px] text-slate-500">2 distinct roots</span>
      </div>
      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2">
        <svg viewBox="0 0 110 90" className="h-20 w-full" aria-label="D equals 0">
          <line x1="8" y1="62" x2="102" y2="62" stroke="#94A3B8" strokeWidth="1.5" />
          <path d="M20,18 Q55,106 90,18" fill="none" stroke="#2563EB" strokeWidth="2.5" />
          <circle cx="55" cy="62" r="3.5" fill="#2563EB" />
        </svg>
        <span className="text-[11px] font-bold text-blue-700">D = 0</span>
        <span className="text-[10px] text-slate-500">2 equal roots</span>
      </div>
      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2">
        <svg viewBox="0 0 110 90" className="h-20 w-full" aria-label="D less than 0">
          <line x1="8" y1="70" x2="102" y2="70" stroke="#94A3B8" strokeWidth="1.5" />
          <path d="M20,12 Q55,82 90,12" fill="none" stroke="#E11D48" strokeWidth="2.5" />
        </svg>
        <span className="text-[11px] font-bold text-rose-700">D &lt; 0</span>
        <span className="text-[10px] text-slate-500">No real roots</span>
      </div>
    </div>
  );
}
