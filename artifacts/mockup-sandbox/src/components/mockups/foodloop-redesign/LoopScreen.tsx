export function LoopScreen() {
  const pillars = [
    {
      key: "Recover",
      score: 69,
      status: "Schwach",
      insight: "Dein HRV liegt 11 % unter deiner Baseline.",
      action: "Erholungsplan ansehen",
      bar: 0.69,
      priority: true,
    },
    {
      key: "Move",
      score: 76,
      status: "Fair",
      insight: "Leichte Bewegung empfohlen — kein intensives Training heute.",
      action: "Zone-2-Walk starten",
      bar: 0.76,
      priority: false,
    },
    {
      key: "Fuel",
      score: 84,
      status: "Gut",
      insight: "Protein liegt leicht unter dem Ziel.",
      action: "Mahlzeit loggen",
      bar: 0.84,
      priority: false,
    },
    {
      key: "Mind",
      score: 81,
      status: "Gut",
      insight: "Stress ist heute stabil.",
      action: "Check-in starten",
      bar: 0.81,
      priority: false,
    },
  ];

  return (
    <div className="w-[390px] h-[844px] bg-white flex flex-col overflow-hidden font-sans relative select-none">
      {/* Status bar */}
      <div className="flex justify-between items-center px-6 pt-4 pb-2">
        <span className="text-[13px] font-semibold text-black">9:41</span>
        <div className="flex gap-1.5 items-center">
          <div className="w-4 h-3 rounded-sm bg-black opacity-80" />
        </div>
      </div>

      {/* Header */}
      <div className="px-6 pt-3 pb-4">
        <h1 className="text-[32px] font-black text-black leading-none tracking-tight">Loop</h1>
        <p className="text-[14px] text-black/40 mt-1">Deine 4 Gesundheitssäulen heute</p>
      </div>

      {/* Pillar Cards */}
      <div className="flex-1 overflow-y-auto px-6 flex flex-col gap-3 pb-32">
        {pillars.map((p) => (
          <div
            key={p.key}
            className={`rounded-3xl overflow-hidden ${p.priority ? "bg-black" : "bg-black/[0.04]"}`}
          >
            <div className="p-5">
              {/* Header row */}
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[18px] font-black ${p.priority ? "text-white" : "text-black"}`}>{p.key}</span>
                    {p.priority && (
                      <span className="text-[10px] bg-white/20 text-white font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">Fokus heute</span>
                    )}
                  </div>
                  <span className={`text-[12px] font-medium mt-0.5 ${p.priority ? "text-white/50" : "text-black/40"}`}>{p.status}</span>
                </div>
                <div className="text-right">
                  <span className={`text-[36px] font-black leading-none ${p.priority ? "text-white" : "text-black"}`}>{p.score}</span>
                  <span className={`text-[14px] ${p.priority ? "text-white/40" : "text-black/30"} ml-0.5`}>/100</span>
                </div>
              </div>

              {/* Progress bar */}
              <div className={`h-1 rounded-full mb-3 ${p.priority ? "bg-white/15" : "bg-black/8"}`}>
                <div
                  className={`h-full rounded-full ${p.priority ? "bg-white" : "bg-black"}`}
                  style={{ width: `${p.bar * 100}%` }}
                />
              </div>

              {/* Insight */}
              <p className={`text-[13px] leading-snug mb-4 ${p.priority ? "text-white/70" : "text-black/50"}`}>{p.insight}</p>

              {/* Action button */}
              <button
                className={`w-full py-3 rounded-2xl text-[13px] font-bold ${
                  p.priority
                    ? "bg-white text-black"
                    : "bg-black text-white"
                }`}
              >
                {p.action}
              </button>
            </div>
          </div>
        ))}

        {/* Coach card */}
        <div className="border border-black/8 rounded-2xl px-4 py-3 flex items-center gap-3 mt-1">
          <div className="w-8 h-8 rounded-full bg-black flex items-center justify-center flex-shrink-0">
            <span className="text-white text-[14px]">✦</span>
          </div>
          <p className="flex-1 text-[13px] text-black font-medium">Soll ich heute trainieren?</p>
          <span className="text-black/30 text-[18px]">›</span>
        </div>
      </div>

      {/* Bottom Navigation */}
      <div className="absolute bottom-0 left-0 right-0 bg-white border-t border-black/8 px-4 pt-2 pb-6">
        <div className="flex justify-around items-center">
          {[
            { label: "Home", active: false, icon: "⌂" },
            { label: "Loop", active: true, icon: "◎" },
            { label: "Connect", active: false, icon: "⊕" },
            { label: "Coach", active: false, icon: "✦" },
            { label: "Profil", active: false, icon: "○" },
          ].map((tab) => (
            <div key={tab.label} className="flex flex-col items-center gap-1">
              <span className={`text-[20px] leading-none ${tab.active ? "text-black" : "text-black/25"}`}>{tab.icon}</span>
              <span className={`text-[10px] font-semibold ${tab.active ? "text-black" : "text-black/30"}`}>{tab.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
