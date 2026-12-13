const letterSteps = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const sharps = new Set([1, 3, 6, 8, 10]);
const lines = [45, 51, 57, 63, 69];

export function GuitarStaff({ chords, activeColumn, startColumn, endColumn }: {
  chords: number[][];
  activeColumn: number | null;
  startColumn?: number;
  endColumn?: number;
}) {
  const accidentalState = new Map<number, boolean>();
  const barStep = chords.length % 6 === 0 && chords.length % 4 !== 0 ? 6 : 4;

  return (
    <div className="tarot-standard-staff" role="img" aria-label="Pentagrama de guitarra en clave de sol, una octava arriba">
      <svg className="tarot-staff-clef" viewBox="0 0 28 102" aria-hidden="true">
        <path d="M17 72c-8 3-13-4-11-10 2-7 11-10 14-17 2-5 1-10-1-12-5 4-6 10-5 16l6 28c1 7-3 11-7 9-3-1-4-6-1-8 2-1 4 0 4 2-1 2-3 2-4 1m4-11c-4-1-6-4-5-7 1-4 6-6 10-4 7 4 4 13-3 14"
          fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="17" y="97" textAnchor="middle" fontSize="8" fill="currentColor">8</text>
      </svg>
      <svg className="tarot-staff-body" height="102" aria-hidden="true">
        {lines.map((y) => <line key={y} x1="0" x2="100%" y1={y} y2={y} className="tarot-staff-line" />)}
        {chords.map((chord, column) => {
          if (column % barStep === 0) accidentalState.clear();
          const x = `${(column + .5) * 100 / chords.length}%`;
          const pitches = [...new Set(chord)].sort((a, b) => a - b);
          const written = pitches.map((pitch) => {
            const writtenPitch = pitch + 12;
            const pitchClass = writtenPitch % 12;
            const step = Math.floor(writtenPitch / 12) * 7 + letterSteps[pitchClass];
            const sharp = sharps.has(pitchClass);
            const previous = accidentalState.get(step);
            accidentalState.set(step, sharp);
            return { y: 69 - 3 * (step - 37), accidental: sharp === Boolean(previous) ? '' : sharp ? '♯' : '♮' };
          });
          const top = written.at(-1)?.y ?? 57;
          const bottom = written[0]?.y ?? 57;
          const stemUp = (top + bottom) / 2 > 57;
          const stemX = stemUp ? 3.9 : -3.9;
          return (
            <g key={column}>
              {column % barStep === 0 && column !== startColumn && <line x1={`${column * 100 / chords.length}%`} x2={`${column * 100 / chords.length}%`}
                y1="45" y2="69" className="tarot-staff-line" />}
              {activeColumn === column && <rect x={`${column * 100 / chords.length}%`} y="43"
                width={`${100 / chords.length}%`} height="28" fill="#c3d8bb" />}
              <svg x={x} y="0" width="1" height="102" overflow="visible">
                {written.length > 0 && <line x1={stemX} x2={stemX} y1={stemUp ? bottom : top}
                  y2={stemUp ? top - 18 : bottom + 18} stroke="currentColor" />}
                {written.map(({ y, accidental }, index) => {
                  const ledger = y > 69 ? Array.from({ length: Math.floor((y - 69) / 6) }, (_, i) => 75 + i * 6)
                    : Array.from({ length: Math.max(0, Math.floor((45 - y) / 6)) }, (_, i) => 39 - i * 6);
                  const offset = index && written[index - 1].y - y === 3 ? (stemUp ? 7 : -7) : 0;
                  return (
                    <g key={pitches[index]} transform={`translate(${offset} 0)`}>
                      {ledger.map((level) => <line key={level} x1="-7" x2="7" y1={level} y2={level} className="tarot-staff-line" />)}
                      <ellipse cx="0" cy={y} rx="4.3" ry="2.9" fill="currentColor" transform={`rotate(-19 0 ${y})`} />
                      {accidental && <text x="-9" y={y + 3} textAnchor="end" fontSize="10" fill="currentColor">{accidental}</text>}
                    </g>
                  );
                })}
              </svg>
            </g>
          );
        })}
        {endColumn !== undefined && <svg x={`${endColumn * 100 / chords.length}%`} width="1" height="102" overflow="visible">
          <path d="M-5 45V69" stroke="currentColor" /><path d="M-1.5 45V69" stroke="currentColor" strokeWidth="3" />
        </svg>}
      </svg>
    </div>
  );
}
