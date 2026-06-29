export function HomeScreen() {
  return (
    <div className="w-[390px] h-[844px] bg-white flex flex-col overflow-hidden font-sans relative select-none">
      {/* Status bar */}
      <div className="flex justify-between items-center px-6 pt-4 pb-2">
        <span className="text-[13px] font-semibold text-black">9:41</span>
        <div className="flex gap-1.5 items-center">
          <svg width="16" height="12" viewBox="0 0 16 12" fill="none"><rect x="0" y="3" width="3" height="9" rx="0.5" fill="black"/><rect x="4.5" y="2" width="3" height="10" rx="0.5" fill="black"/><rect x="9" y="0" width="3" height="12" rx="0.5" fill="black"/><rect x="13.5" y="0" width="2.5" height="12" rx="0.5" fill="black" opacity="0.3"/></svg>
          <svg width="16" height="12" viewBox="0 0 24 12" fill="black"><path d="M1 4C1 2.34 2.34 1 4 1h16c1.66 0 3 1.34 3 3v4c0 1.66-1.34 3-3 3H4C2.34 11 1 9.66 1 8V4zm1.5.5v3c0 .83.67 1.5 1.5 1.5h16c.83 0 1.5-.67 1.5-1.5v-3c0-.83-.67-1.5-1.5-1.5H4C3.17 3 2.5 3.67 2.5 4.5zm15 .75h1.5v1.5H17.5v-1.5z"/></svg>
        </div>
      </div>

      {/* Greeting */}
      <div className="px-6 pt-3 pb-1">
        <p className="text-[13px] text-black/40 font-medium tracking-wide uppercase">Montag, 29. Juni</p>
        <h1 className="text-[28px] font-bold text-black leading-tight mt-0.5">Guten Morgen, Anna.</h1>
        <p className="text-[15px] text-black/50 mt-1 leading-snug">Dein Körper ist heute leicht untererholt.</p>
      </div>

      {/* Biological Score — hero card */}
      <div className="mx-6 mt-4 bg-black rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[12px] text-white/50 uppercase tracking-widest font-medium mb-1">Biological Score</p>
            <div className="flex items-end gap-2">
              <span className="text-[56px] font-black text-white leading-none">74</span>
              <span className="text-[22px] text-white/40 font-light mb-1">/100</span>
            </div>
            <span className="inline-block mt-2 bg-white/10 text-white text-[11px] font-semibold px-3 py-1 rounded-full">Fair • Recover ist schwach</span>
          </div>
          {/* Minimal orb */}
          <div className="relative w-20 h-20">
            <div className="absolute inset-0 rounded-full border-4 border-white/10" />
            <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-white border-r-white/60" style={{ transform: "rotate(-30deg)" }} />
            <div className="absolute inset-2 rounded-full bg-white/5 flex items-center justify-center">
              <span className="text-white/60 text-[11px] font-medium">HRV −11%</span>
            </div>
          </div>
        </div>
        <button className="w-full mt-5 bg-white text-black text-[14px] font-bold py-3 rounded-2xl">
          Tagesplan starten →
        </button>
      </div>

      {/* Today's focus */}
      <div className="px-6 mt-4">
        <p className="text-[11px] text-black/40 uppercase tracking-widest font-semibold mb-2">Heute Fokus</p>
        <p className="text-[16px] text-black font-medium leading-snug">Priorisiere Erholung und leichte Zone-2-Bewegung.</p>
      </div>

      {/* 3 Action Cards */}
      <div className="px-6 mt-4 flex flex-col gap-2.5">
        <p className="text-[11px] text-black/40 uppercase tracking-widest font-semibold">Nächste 3 Schritte</p>

        {[
          { num: "1", icon: "💧", text: "750 ml Wasser bis 12:00 Uhr", tag: "Fuel" },
          { num: "2", icon: "🚶", text: "25 Min. Zone-2-Spaziergang", tag: "Move" },
          { num: "3", icon: "🥗", text: "30 g Protein zur nächsten Mahlzeit", tag: "Recover" },
        ].map((a) => (
          <div key={a.num} className="flex items-center gap-3 bg-black/[0.03] rounded-2xl px-4 py-3">
            <span className="text-[18px]">{a.icon}</span>
            <span className="flex-1 text-[14px] text-black font-medium leading-snug">{a.text}</span>
            <span className="text-[10px] text-black/30 font-semibold border border-black/10 rounded-full px-2 py-0.5">{a.tag}</span>
          </div>
        ))}
      </div>

      {/* Coach suggestion */}
      <div className="mx-6 mt-4 border border-black/8 rounded-2xl px-4 py-3 flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-black flex items-center justify-center flex-shrink-0">
          <span className="text-white text-[14px]">✦</span>
        </div>
        <div className="flex-1">
          <p className="text-[12px] text-black/40 font-medium">FoodLoop Coach</p>
          <p className="text-[13px] text-black font-medium">Warum ist mein Score heute niedriger?</p>
        </div>
        <span className="text-black/30 text-[18px]">›</span>
      </div>

      {/* Bottom Navigation */}
      <div className="absolute bottom-0 left-0 right-0 bg-white border-t border-black/8 px-4 pt-2 pb-6">
        <div className="flex justify-around items-center">
          {[
            { label: "Home", active: true, icon: (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
            )},
            { label: "Loop", active: false, icon: (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/></svg>
            )},
            { label: "Connect", active: false, icon: (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            )},
            { label: "Coach", active: false, icon: (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            )},
            { label: "Profil", active: false, icon: (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            )},
          ].map((tab) => (
            <div key={tab.label} className="flex flex-col items-center gap-1">
              <div className={tab.active ? "text-black" : "text-black/30"}>
                {tab.icon}
              </div>
              <span className={`text-[10px] font-semibold ${tab.active ? "text-black" : "text-black/30"}`}>{tab.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
