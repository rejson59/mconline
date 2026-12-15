import { useEffect, useRef, useState } from 'react';
import type { SignLines } from '../game/signs';

interface Props {
  initialLines: SignLines;
  onSave: (lines: SignLines) => void;
  onCancel: () => void;
}

/**
 * Minecraft Java Edition style 4-line wooden oak sign editor GUI.
 */
export function SignScreen({ initialLines, onSave, onCancel }: Props) {
  const [lines, setLines] = useState<SignLines>([...initialLines] as SignLines);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([null, null, null, null]);

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  const updateLine = (idx: number, val: string) => {
    const clean = val.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 18);
    setLines((prev) => {
      const next = [...prev] as SignLines;
      next[idx] = clean;
      return next;
    });
  };

  const commit = () => onSave(lines);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/65 p-4 select-none"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          commit();
        }
      }}
    >
      <div className="mb-4 text-center text-xl font-bold text-white mc-text drop-shadow">
        Edytuj napis na tabliczce
      </div>

      {/* Authentic oak-plank wooden sign board */}
      <div
        className="w-full max-w-[360px] rounded-sm px-4 py-4 shadow-2xl"
        style={{
          background: 'linear-gradient(180deg, #b88c52 0%, #a57a42 48%, #986d38 100%)',
          border: '4px solid #6e4e26',
          boxShadow: 'inset 0 0 0 2px rgba(255,232,190,0.3), 0 12px 28px rgba(0,0,0,0.65)',
        }}
      >
        <div className="flex flex-col gap-1.5">
          {[0, 1, 2, 3].map((i) => (
            <input
              key={i}
              ref={(el) => { inputsRef.current[i] = el; }}
              type="text"
              value={lines[i]}
              maxLength={18}
              placeholder={i === 0 ? 'Wpisz tekst...' : ''}
              onChange={(e) => updateLine(i, e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (i < 3) inputsRef.current[i + 1]?.focus();
                  else commit();
                } else if (e.key === 'ArrowDown' && i < 3) {
                  e.preventDefault();
                  inputsRef.current[i + 1]?.focus();
                } else if (e.key === 'ArrowUp' && i > 0) {
                  e.preventDefault();
                  inputsRef.current[i - 1]?.focus();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  commit();
                }
              }}
              className="w-full bg-transparent text-center font-mono text-lg font-bold tracking-wide text-[#1a1005] placeholder:text-[#5c3f1d]/60 focus:bg-[#f6dfad]/30 focus:outline-none"
              style={{ textShadow: '0 1px 0 rgba(255,235,195,0.45)' }}
            />
          ))}
        </div>
      </div>

      {/* Sign post */}
      <div
        className="h-10 w-6 shadow-md"
        style={{
          background: 'linear-gradient(90deg, #8b6332, #a87b43, #7a5427)',
          borderLeft: '2px solid #5e3f1c',
          borderRight: '2px solid #5e3f1c',
        }}
      />

      <div className="mt-5 flex items-center gap-3">
        <button
          type="button"
          className="mc-btn px-8 py-2 text-base"
          onClick={commit}
        >
          Gotowe
        </button>
        <button
          type="button"
          className="mc-btn px-5 py-2 text-base opacity-85"
          onClick={onCancel}
        >
          Anuluj
        </button>
      </div>
    </div>
  );
}
