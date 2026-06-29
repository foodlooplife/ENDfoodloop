export function CoachScreen() {
  const messages = [
    {
      role: "coach",
      text: "Dein Score ist heute niedriger, weil deine HRV heute Nacht 11 % unter deiner 7-Tage-Baseline lag. Das bedeutet: Dein Körper hat sich gestern nicht vollständig erholt.",
      chips: null,
    },
    {
      role: "coach",
      text: "Empfehlung: Kein intensives Training heute. Ein leichter Zone-2-Spaziergang (25 Min.) unterstützt die Erholung, ohne das System zusätzlich zu belasten.",
      chips: ["Warum Zone 2?", "Plan anpassen", "Verstanden"],
    },
  ];

  const suggestions = [
    "Warum ist mein Score niedriger?",
    "Was soll ich heute essen?",
    "Soll ich heute trainieren?",
    "Wie schlafe ich heute Nacht besser?",
  ];

  return (
    <div className="w-[390px] h-[844px] bg-white flex flex-col overflow-hidden font-sans relative select-none">
      {/* Status bar */}
      <div className="flex justify-between items-center px-6 pt-4 pb-2">
        <span className="text-[13px] font-semibold text-black">9:41</span>
      </div>

      {/* Header */}
      <div className="px-6 pt-2 pb-4 border-b border-black/6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-black flex items-center justify-center">
            <span className="text-white text-[18px]">✦</span>
          </div>
          <div>
            <h1 className="text-[18px] font-black text-black leading-none">FoodLoop Coach</h1>
            <p className="text-[12px] text-black/40 mt-0.5">Online · Basiert auf deinen Daten</p>
          </div>
        </div>
      </div>

      {/* Daily summary card */}
      <div className="mx-6 mt-4 bg-black/[0.04] rounded-2xl px-4 py-3">
        <p className="text-[11px] text-black/40 uppercase tracking-widest font-semibold mb-1">Zusammenfassung heute</p>
        <p className="text-[14px] text-black font-medium leading-snug">
          Score 74 · Recover schwach · Zone 2 empfohlen · Protein +30g
        </p>
        <button className="mt-2 text-[12px] font-bold text-black underline">Details ansehen</button>
      </div>

      {/* Chat area */}
      <div className="flex-1 overflow-y-auto px-6 pt-4 flex flex-col gap-4 pb-4">
        {/* User message */}
        <div className="flex justify-end">
          <div className="bg-black text-white text-[14px] font-medium px-4 py-3 rounded-2xl rounded-tr-sm max-w-[75%] leading-snug">
            Warum ist mein Score heute niedriger?
          </div>
        </div>

        {/* Coach messages */}
        {messages.map((msg, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="bg-black/[0.04] text-black text-[14px] px-4 py-3 rounded-2xl rounded-tl-sm max-w-[85%] leading-snug">
              {msg.text}
            </div>
            {msg.chips && (
              <div className="flex flex-wrap gap-2 ml-1">
                {msg.chips.map((chip) => (
                  <button
                    key={chip}
                    className="text-[12px] font-semibold border border-black/15 text-black px-3 py-1.5 rounded-full"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Quick suggestions */}
      <div className="px-6 pb-3">
        <p className="text-[11px] text-black/40 uppercase tracking-widest font-semibold mb-2">Frag den Coach</p>
        <div className="flex flex-col gap-1.5">
          {suggestions.map((s) => (
            <button
              key={s}
              className="text-left text-[13px] text-black font-medium bg-black/[0.03] rounded-xl px-4 py-2.5"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Input bar */}
      <div className="px-6 pb-8 pt-2 border-t border-black/6">
        <div className="flex gap-2 items-center bg-black/[0.04] rounded-2xl px-4 py-3">
          <input
            className="flex-1 bg-transparent text-[14px] text-black outline-none placeholder:text-black/30"
            placeholder="Frag FoodLoop Coach..."
          />
          <button className="w-8 h-8 bg-black rounded-full flex items-center justify-center flex-shrink-0">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
