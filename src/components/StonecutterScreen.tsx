import { useState } from 'react';
import type { Game } from '../game/engine';
import { displayName } from '../game/items';
import { stonecutterOptionsFor } from '../game/stonecutter';
import { iconForStack } from '../game/itemIcons';

export function StonecutterScreen({ game, icons, onChange }: { game: Game; icons: Record<number, string>; onChange: () => void }) {
  const [, setTick] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(() => {
    for (let i = 0; i < game.inventory.slots.length; i++) {
      const s = game.inventory.slots[i];
      if (s && stonecutterOptionsFor(s.id).length > 0) return i;
    }
    return null;
  });

  const refresh = () => {
    setTick((t) => t + 1);
    onChange();
  };

  const stack = selectedSlot !== null ? game.inventory.slots[selectedSlot] : null;
  const options = stack ? stonecutterOptionsFor(stack.id) : [];

  const cut = (outputId: number, count: number, all: boolean) => {
    if (selectedSlot === null) return;
    const s = game.inventory.slots[selectedSlot];
    if (!s || s.count <= 0) return;
    const times = all ? s.count : 1;
    let done = 0;
    for (let i = 0; i < times; i++) {
      if (!game.inventory.add(outputId, count)) break;
      s.count--;
      done++;
    }
    if (s.count <= 0) {
      game.inventory.slots[selectedSlot] = null;
      setSelectedSlot(null);
    }
    if (done > 0) game.playUiClick();
    refresh();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 select-none"
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          game.closeInventory();
        }
      }}
    >
      <div
        className="w-full max-w-[460px] rounded-sm p-4 text-[#202020] shadow-2xl"
        style={{ background: '#c6c6c6', border: '4px solid #373737', boxShadow: 'inset 3px 3px 0 #fff, inset -3px -3px 0 #555' }}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="text-base font-bold mc-text">Przecinarka</div>
          <button
            type="button"
            className="px-2 py-0.5 text-sm font-bold text-white"
            style={{ background: '#7c7c7c', border: '2px solid #222' }}
            onClick={() => game.closeInventory()}
          >
            ✕
          </button>
        </div>

        <div className="mb-3 flex flex-col gap-2">
          <div className="text-xs font-semibold text-[#404040]">
            {stack ? `Wybrany blok: ${displayName(stack.id)} (×${stack.count}) — kliknij wynik (Shift = wszystko)` : 'Wybierz blok kamienia z ekwipunku poniżej:'}
          </div>
          <div className="grid max-h-[140px] grid-cols-5 gap-1.5 overflow-y-auto rounded-sm bg-[#8b8b8b] p-2">
            {options.length === 0 ? (
              <div className="col-span-5 py-4 text-center text-xs text-white/85">
                Brak dostępnych wycięć dla wybranego slotu
              </div>
            ) : options.map((opt) => (
              <button
                key={`${opt.input}-${opt.output}`}
                type="button"
                title={`${displayName(opt.output)} ×${opt.count}`}
                onClick={(e) => cut(opt.output, opt.count, e.shiftKey)}
                className="relative flex h-12 flex-col items-center justify-center bg-[#a8a8a8] hover:bg-[#c0d4c0]"
                style={{ border: '2px solid #373737', boxShadow: 'inset 1px 1px 0 #fff' }}
              >
                {icons[opt.output] && <img src={icons[opt.output]} alt={displayName(opt.output)} className="h-8 w-8" style={{ imageRendering: 'pixelated' }} />}
                <span className="absolute right-0.5 bottom-0 text-[10px] font-bold text-white drop-shadow">{opt.count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mb-1 text-xs font-semibold text-[#404040]">Ekwipunek (kliknij kamień / cegłę / piaskowiec)</div>
        <div className="grid grid-cols-9 gap-1 bg-[#8b8b8b] p-1.5">
          {game.inventory.slots.map((s, i) => {
            const cuttable = !!s && stonecutterOptionsFor(s.id).length > 0;
            const active = selectedSlot === i;
            return (
              <button
                key={i}
                type="button"
                onClick={() => cuttable && setSelectedSlot(i)}
                title={s ? displayName(s.id) : ''}
                className="relative flex h-9 w-9 items-center justify-center"
                style={{
                  background: active ? '#7fb87f' : cuttable ? '#9e9e9e' : '#7b7b7b',
                  border: active ? '2px solid #1e6b1e' : '2px solid #373737',
                  opacity: cuttable ? 1 : 0.55,
                }}
              >
                {s && icons[s.id] && <img src={iconForStack(icons, s)} alt={displayName(s.id)} className="h-7 w-7" style={{ imageRendering: 'pixelated' }} />}
                {s && s.count > 1 && <span className="absolute right-0.5 bottom-0 text-[9px] font-bold text-white drop-shadow">{s.count}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
