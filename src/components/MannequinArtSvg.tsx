import React, { useId } from 'react';
import {
  MANNEQUIN_FINISHES,
  type MannequinFinish,
  type MannequinFinishId,
} from '../data/mannequinsCatalog';

interface MannequinArtSvgProps {
  mannequinId: string;
  finishId?: MannequinFinishId;
  flipped?: boolean;
  traceOpacity?: number;
  className?: string;
}

const getFinish = (id?: MannequinFinishId): MannequinFinish =>
  MANNEQUIN_FINISHES.find((f) => f.id === id) ?? MANNEQUIN_FINISHES[0];

/**
 * Reusable luxury golden tripod stand + ornamental finial for atelier dress forms.
 */
const GoldTripodStand: React.FC<{
  goldGrad: string;
  goldStroke: string;
  poleTopY: number;
  baseY?: number;
  centerX?: number;
}> = ({ goldGrad, goldStroke, poleTopY, baseY = 518, centerX = 160 }) => (
  <g>
    {/* Subtle floor contact shadow */}
    <ellipse cx={centerX} cy={baseY + 12} rx={68} ry={8} fill="rgba(22,12,4,0.22)" />
    {/* Decorative fluted collar under bust */}
    <ellipse cx={centerX} cy={poleTopY} rx={17} ry={5.5} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={1.1} />
    <path
      d={`M ${centerX - 11} ${poleTopY + 2} Q ${centerX} ${poleTopY + 14} ${centerX + 11} ${poleTopY + 2}`}
      fill={`url(#${goldGrad})`}
      stroke={goldStroke}
      strokeWidth={1}
    />
    {/* Central polished brass pole with ornamental turnings */}
    <rect x={centerX - 4.2} y={poleTopY + 8} width={8.4} height={baseY - poleTopY - 38} rx={3} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={0.9} />
    <ellipse cx={centerX} cy={poleTopY + 42} rx={8.5} ry={4} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={0.9} />
    <ellipse cx={centerX} cy={baseY - 46} rx={11} ry={5} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={1} />
    <circle cx={centerX} cy={baseY - 35} r={8} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={1} />
    {/* Three Baroque Cabriole Scroll Legs */}
    <path
      d={`M ${centerX - 5} ${baseY - 34} C ${centerX - 28} ${baseY - 22}, ${centerX - 48} ${baseY - 6}, ${centerX - 58} ${baseY + 8} C ${centerX - 62} ${baseY + 12}, ${centerX - 51} ${baseY + 14}, ${centerX - 47} ${baseY + 7} C ${centerX - 38} ${baseY - 5}, ${centerX - 20} ${baseY - 14}, ${centerX - 3} ${baseY - 24} Z`}
      fill={`url(#${goldGrad})`}
      stroke={goldStroke}
      strokeWidth={1}
    />
    <path
      d={`M ${centerX + 5} ${baseY - 34} C ${centerX + 28} ${baseY - 22}, ${centerX + 48} ${baseY - 6}, ${centerX + 58} ${baseY + 8} C ${centerX + 62} ${baseY + 12}, ${centerX + 51} ${baseY + 14}, ${centerX + 47} ${baseY + 7} C ${centerX + 38} ${baseY - 5}, ${centerX + 20} ${baseY - 14}, ${centerX + 3} ${baseY - 24} Z`}
      fill={`url(#${goldGrad})`}
      stroke={goldStroke}
      strokeWidth={1}
    />
    <path
      d={`M ${centerX - 4} ${baseY - 30} L ${centerX + 4} ${baseY - 30} L ${centerX + 6} ${baseY + 11} C ${centerX + 3} ${baseY + 15}, ${centerX - 3} ${baseY + 15}, ${centerX - 6} ${baseY + 11} Z`}
      fill={`url(#${goldGrad})`}
      stroke={goldStroke}
      strokeWidth={0.95}
    />
  </g>
);

const GoldPedestalBase: React.FC<{
  goldGrad: string;
  goldStroke: string;
  poleTopY: number;
  baseY?: number;
  centerX?: number;
  width?: number;
}> = ({ goldGrad, goldStroke, poleTopY, baseY = 516, centerX = 160, width = 104 }) => (
  <g>
    <ellipse cx={centerX} cy={baseY + 12} rx={width * 0.62} ry={8} fill="rgba(22,12,4,0.22)" />
    <ellipse cx={centerX} cy={poleTopY} rx={16} ry={5} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={1} />
    <rect x={centerX - 4.5} y={poleTopY + 3} width={9} height={baseY - poleTopY - 18} rx={3} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={0.9} />
    <ellipse cx={centerX} cy={baseY - 20} rx={14} ry={5.5} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={1} />
    <path
      d={`M ${centerX - width * 0.42} ${baseY} C ${centerX - width * 0.3} ${baseY - 18}, ${centerX + width * 0.3} ${baseY - 18}, ${centerX + width * 0.42} ${baseY} L ${centerX + width * 0.5} ${baseY + 9} C ${centerX + width * 0.25} ${baseY + 14}, ${centerX - width * 0.25} ${baseY + 14}, ${centerX - width * 0.5} ${baseY + 9} Z`}
      fill={`url(#${goldGrad})`}
      stroke={goldStroke}
      strokeWidth={1.1}
    />
  </g>
);

const GoldNeckFinial: React.FC<{
  goldGrad: string;
  goldStroke: string;
  cx?: number;
  y?: number;
  crown?: boolean;
}> = ({ goldGrad, goldStroke, cx = 160, y = 78, crown = false }) => (
  <g>
    {/* Neck brass ring */}
    <ellipse cx={cx} cy={y + 18} rx={21} ry={6.5} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={1.1} />
    <ellipse cx={cx} cy={y + 14} rx={18} ry={5} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={0.9} />
    {crown ? (
      <>
        {/* Victorian filigree mini-crown finial */}
        <path
          d={`M ${cx - 16} ${y + 12} L ${cx - 21} ${y - 6} L ${cx - 9} ${y + 3} L ${cx} ${y - 14} L ${cx + 9} ${y + 3} L ${cx + 21} ${y - 6} L ${cx + 16} ${y + 12} Z`}
          fill={`url(#${goldGrad})`}
          stroke={goldStroke}
          strokeWidth={1.1}
        />
        <circle cx={cx} cy={y - 16} r={3.2} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={0.8} />
        <circle cx={cx - 21} cy={y - 8} r={2.3} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={0.7} />
        <circle cx={cx + 21} cy={y - 8} r={2.3} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={0.7} />
      </>
    ) : (
      <>
        {/* Classical French turned orb & fleur finial */}
        <path
          d={`M ${cx - 6} ${y + 12} C ${cx - 10} ${y + 4}, ${cx - 4} ${y - 3}, ${cx} ${y - 12} C ${cx + 4} ${y - 3}, ${cx + 10} ${y + 4}, ${cx + 6} ${y + 12} Z`}
          fill={`url(#${goldGrad})`}
          stroke={goldStroke}
          strokeWidth={1}
        />
        <circle cx={cx} cy={y - 14} r={5} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={0.95} />
      </>
    )}
  </g>
);

const GoldJoint: React.FC<{
  cx: number;
  cy: number;
  r: number;
  goldGrad: string;
  goldStroke: string;
}> = ({ cx, cy, r, goldGrad, goldStroke }) => (
  <g>
    <circle cx={cx} cy={cy} r={r} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={0.9} />
    <circle cx={cx - r * 0.28} cy={cy - r * 0.28} r={r * 0.28} fill="rgba(255,253,235,0.72)" />
  </g>
);

const CoutureHead: React.FC<{
  cx: number;
  cy: number;
  rx?: number;
  ry?: number;
  tiltDeg?: number;
  bodyGrad: string;
  bodyStroke: string;
  goldGrad: string;
  goldStroke: string;
  goldMid: string;
  hasCrownLine?: boolean;
}> = ({
  cx,
  cy,
  rx = 18.5,
  ry = 25,
  tiltDeg = 0,
  bodyGrad,
  bodyStroke,
  goldGrad,
  goldStroke,
  goldMid,
  hasCrownLine = true,
}) => (
  <g transform={tiltDeg ? `rotate(${tiltDeg} ${cx} ${cy})` : undefined}>
    <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${bodyGrad})`} stroke={bodyStroke} strokeWidth={1.35} />
    {hasCrownLine && (
      <>
        <path
          d={`M ${cx} ${cy - ry + 1} L ${cx} ${cy + ry - 1}`}
          stroke={goldMid}
          strokeWidth={0.95}
          strokeDasharray="3 2.5"
          opacity={0.85}
        />
        <path
          d={`M ${cx - rx + 2} ${cy - 2} Q ${cx} ${cy + 3} ${cx + rx - 2} ${cy - 2}`}
          fill="none"
          stroke={goldMid}
          strokeWidth={0.95}
          opacity={0.78}
        />
      </>
    )}
    {/* Golden hair-crown / atelier cap accent */}
    <path
      d={`M ${cx - rx * 0.72} ${cy - ry * 0.62} Q ${cx} ${cy - ry * 0.96} ${cx + rx * 0.72} ${cy - ry * 0.62}`}
      fill="none"
      stroke={`url(#${goldGrad})`}
      strokeWidth={2.2}
      strokeLinecap="round"
    />
    <circle cx={cx} cy={cy - ry - 1.5} r={2.6} fill={`url(#${goldGrad})`} stroke={goldStroke} strokeWidth={0.7} />
  </g>
);

const GoldFloorRing: React.FC<{
  cx?: number;
  cy?: number;
  rx?: number;
  goldGrad: string;
  goldStroke: string;
}> = ({ cx = 160, cy = 524, rx = 64, goldGrad, goldStroke }) => (
  <g>
    <ellipse cx={cx} cy={cy + 3} rx={rx + 8} ry={10} fill="rgba(20,10,3,0.22)" />
    <ellipse cx={cx} cy={cy} rx={rx} ry={8.5} fill="none" stroke={`url(#${goldGrad})`} strokeWidth={2.4} />
    <ellipse cx={cx} cy={cy} rx={rx - 7} ry={5.5} fill="none" stroke={goldStroke} strokeWidth={0.8} strokeDasharray="4 4" opacity={0.7} />
  </g>
);

/**
 * High-fashion couture atelier SVG illustration engine for all 24 mannequins
 * across 4 selectable metallic-gold finishes.
 */
export const MannequinArtSvg: React.FC<MannequinArtSvgProps> = ({
  mannequinId,
  finishId = 'marfil-oro',
  flipped = false,
  traceOpacity = 1,
  className = 'w-full h-full',
}) => {
  const rawUid = useId().replace(/:/g, '');
  const bodyGrad = `mq-body-${rawUid}`;
  const goldGrad = `mq-gold-${rawUid}`;
  const finish = getFinish(finishId);
  const strokeW = finish.isSketch ? 1.65 : 1.35;

  const seamProps = {
    fill: 'none',
    stroke: finish.goldMid,
    strokeWidth: finish.isSketch ? 1.35 : 1.15,
    strokeLinecap: 'round' as const,
  };

  const renderModel = () => {
    switch (mannequinId) {
      /* ==================== 1. BUSTOS ALTA COSTURA ==================== */
      case 'busto-imperial':
        return (
          <g>
            <GoldTripodStand goldGrad={goldGrad} goldStroke={finish.goldDeep} poleTopY={356} />
            <GoldNeckFinial goldGrad={goldGrad} goldStroke={finish.goldDeep} cx={160} y={76} />
            {/* Classic French hourglass dress form */}
            <path
              d="M 142 96 L 142 114 C 122 121, 98 131, 92 148 C 88 160, 99 175, 108 192 C 117 210, 121 226, 118 242 C 114 261, 93 288, 93 316 C 93 336, 108 352, 160 356 C 212 352, 227 336, 227 316 C 227 288, 206 261, 202 242 C 199 226, 203 210, 212 192 C 221 175, 232 160, 228 148 C 222 131, 198 121, 178 114 L 178 96 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Gold princess seams, bust line, waist cinch & bottom gold trim */}
            <path d="M 160 112 L 160 355" {...seamProps} strokeDasharray="4 2.5" />
            <path d="M 136 122 C 126 164, 134 212, 132 242 C 130 278, 121 314, 123 351" {...seamProps} />
            <path d="M 184 122 C 194 164, 186 212, 188 242 C 190 278, 199 314, 197 351" {...seamProps} />
            <path d="M 103 184 Q 160 202 217 184" {...seamProps} opacity={0.78} />
            <path d="M 117 242 Q 160 250 203 242" stroke={`url(#${goldGrad})`} strokeWidth={4.2} fill="none" strokeLinecap="round" />
            <circle cx={160} cy={246} r={4.5} fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={0.9} />
            <path d="M 94 316 Q 160 326 226 316" {...seamProps} opacity={0.65} />
            {/* Armhole brass caps */}
            <ellipse cx={96} cy={154} rx={7} ry={16} transform="rotate(-14 96 154)" fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={0.9} opacity={0.85} />
            <ellipse cx={224} cy={154} rx={7} ry={16} transform="rotate(14 224 154)" fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={0.9} opacity={0.85} />
          </g>
        );

      case 'busto-tres-cuartos':
        return (
          <g>
            <GoldPedestalBase goldGrad={goldGrad} goldStroke={finish.goldDeep} poleTopY={358} centerX={162} />
            <GoldNeckFinial goldGrad={goldGrad} goldStroke={finish.goldDeep} cx={154} y={76} />
            {/* 3/4 turned sculptural dress form */}
            <path
              d="M 138 96 L 138 115 C 118 122, 102 134, 98 152 C 95 168, 105 186, 110 206 C 114 223, 114 238, 112 248 C 107 272, 96 296, 102 324 C 108 344, 134 356, 166 358 C 204 358, 224 342, 224 318 C 224 288, 206 264, 201 244 C 197 224, 213 206, 218 186 C 223 166, 216 140, 202 128 C 190 120, 178 115, 170 112 L 170 96 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Shifted 3/4 golden seams */}
            <path d="M 146 113 C 142 162, 138 206, 137 244 C 136 286, 141 322, 146 356" {...seamProps} strokeDasharray="4 2.5" />
            <path d="M 176 118 C 188 164, 182 212, 180 245 C 182 284, 195 318, 192 352" {...seamProps} />
            <path d="M 107 246 Q 152 256 202 244" stroke={`url(#${goldGrad})`} strokeWidth={4} fill="none" />
            {/* Draped golden tailoring measuring tape over shoulders */}
            <path
              d="M 132 117 C 122 148, 122 198, 126 266"
              fill="none"
              stroke={`url(#${goldGrad})`}
              strokeWidth={5.2}
              strokeLinecap="round"
            />
            <path
              d="M 132 117 C 122 148, 122 198, 126 266"
              fill="none"
              stroke={finish.goldDeep}
              strokeWidth={1.1}
              strokeDasharray="2 5"
            />
            <path
              d="M 173 116 C 183 152, 185 198, 178 278"
              fill="none"
              stroke={`url(#${goldGrad})`}
              strokeWidth={5.2}
              strokeLinecap="round"
            />
            <path
              d="M 173 116 C 183 152, 185 198, 178 278"
              fill="none"
              stroke={finish.goldDeep}
              strokeWidth={1.1}
              strokeDasharray="2 5"
            />
          </g>
        );

      case 'busto-corse':
        return (
          <g>
            <GoldTripodStand goldGrad={goldGrad} goldStroke={finish.goldDeep} poleTopY={360} />
            <GoldNeckFinial goldGrad={goldGrad} goldStroke={finish.goldDeep} cx={160} y={76} crown />
            {/* Victorian corseted bust with deep sweetheart & flared hips */}
            <path
              d="M 143 96 L 143 115 C 124 123, 100 135, 96 154 C 93 172, 108 190, 118 208 C 128 226, 130 240, 126 250 C 118 274, 84 294, 86 326 C 88 345, 118 358, 160 361 C 202 358, 232 345, 234 326 C 236 294, 202 274, 194 250 C 190 240, 192 226, 202 208 C 212 190, 227 172, 224 154 C 220 135, 196 123, 177 115 L 177 96 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Sweetheart golden bodice line & corset boning ribs */}
            <path
              d="M 103 169 C 118 153, 146 156, 160 176 C 174 156, 202 153, 217 169"
              fill="none"
              stroke={`url(#${goldGrad})`}
              strokeWidth={2.6}
              strokeLinecap="round"
            />
            <path d="M 160 176 L 160 358" stroke={`url(#${goldGrad})`} strokeWidth={2.2} />
            <path d="M 138 164 C 134 202, 139 234, 137 254 C 133 288, 116 320, 118 353" {...seamProps} />
            <path d="M 182 164 C 186 202, 181 234, 183 254 C 187 288, 204 320, 202 353" {...seamProps} />
            <path d="M 116 173 C 120 206, 130 232, 128 252 C 122 280, 98 308, 97 342" {...seamProps} opacity={0.75} />
            <path d="M 204 173 C 200 206, 190 232, 192 252 C 198 280, 222 308, 223 342" {...seamProps} opacity={0.75} />
            {/* Gold corset waist ribbon & diamond buckle */}
            <path d="M 124 248 Q 160 258 196 248" stroke={`url(#${goldGrad})`} strokeWidth={5} fill="none" strokeLinecap="round" />
            <polygon points="160,242 168,252 160,262 152,252" fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={1} />
          </g>
        );

      case 'busto-sastre':
        return (
          <g>
            <GoldPedestalBase goldGrad={goldGrad} goldStroke={finish.goldDeep} poleTopY={366} width={118} />
            <GoldNeckFinial goldGrad={goldGrad} goldStroke={finish.goldDeep} cx={160} y={72} />
            {/* Structured tailored masculine torso */}
            <path
              d="M 139 92 L 139 112 C 114 119, 82 127, 74 146 C 70 158, 76 184, 86 208 C 94 228, 102 246, 104 268 C 106 294, 100 326, 104 348 C 107 360, 128 366, 160 367 C 192 366, 213 360, 216 348 C 220 326, 214 294, 216 268 C 218 246, 226 228, 234 208 C 244 184, 250 158, 246 146 C 238 127, 206 119, 181 112 L 181 92 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Tailoring V-lapel & chest guidelines in gold */}
            <path d="M 160 112 L 160 366" {...seamProps} strokeDasharray="4 2.5" />
            <path d="M 134 114 L 160 226 L 186 114" fill="none" stroke={`url(#${goldGrad})`} strokeWidth={2.2} />
            <path d="M 86 184 Q 160 194 234 184" {...seamProps} opacity={0.8} />
            <path d="M 104 268 Q 160 276 216 268" stroke={`url(#${goldGrad})`} strokeWidth={4} fill="none" />
            <path d="M 124 121 C 122 182, 126 250, 126 361" {...seamProps} opacity={0.7} />
            <path d="M 196 121 C 198 182, 194 250, 194 361" {...seamProps} opacity={0.7} />
            <ellipse cx={79} cy={156} rx={8} ry={20} transform="rotate(-10 79 156)" fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={1} opacity={0.85} />
            <ellipse cx={241} cy={156} rx={8} ry={20} transform="rotate(10 241 156)" fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={1} opacity={0.85} />
          </g>
        );

      /* ==================== 2. PASARELA FEMENINA ==================== */
      case 'pasarela-clasica':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={62} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            {/* Neck */}
            <path d="M 151 94 L 151 116 L 169 116 L 169 94 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            <CoutureHead cx={160} cy={72} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            {/* Right arm relaxed down */}
            <path
              d="M 197 128 C 212 154, 219 194, 217 228 C 215 256, 212 284, 206 306 C 202 313, 196 310, 196 302 C 201 278, 203 250, 203 224 C 202 194, 195 162, 187 142 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Left arm akimbo on hip */}
            <path
              d="M 123 128 C 102 152, 86 184, 88 206 C 90 220, 108 236, 128 248 C 134 250, 137 242, 132 237 C 117 225, 105 212, 104 202 C 103 186, 117 160, 132 142 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Legs in contrapposto */}
            <path
              d="M 125 268 C 122 314, 128 364, 137 404 C 141 436, 144 476, 145 516 C 147 522, 155 522, 157 514 C 158 474, 159 434, 159 398 C 160 356, 161 312, 162 280 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 161 280 C 166 320, 174 366, 182 406 C 186 440, 181 478, 174 514 C 173 522, 182 522, 186 515 C 194 476, 201 436, 197 398 C 195 352, 198 308, 194 268 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Sculpted torso */}
            <path
              d="M 124 126 C 138 117, 182 117, 196 126 C 201 142, 194 166, 187 186 C 181 204, 180 218, 186 234 C 194 252, 201 268, 194 282 C 182 292, 138 292, 126 282 C 119 268, 126 252, 134 234 C 140 218, 139 204, 133 186 C 126 166, 119 142, 124 126 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Couture gold details */}
            <path d="M 160 116 L 160 288" {...seamProps} strokeDasharray="3.5 2.5" />
            <path d="M 134 218 Q 160 225 186 218" stroke={`url(#${goldGrad})`} strokeWidth={3.2} fill="none" />
            <path d="M 130 164 Q 160 176 190 164" {...seamProps} opacity={0.72} />
            <GoldJoint cx={125} cy={133} r={5.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={195} cy={133} r={5.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={95} cy={204} r={4.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={210} cy={222} r={4.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={149} cy={400} r={4.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={189} cy={402} r={4.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'pasarela-desfile':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={58} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path d="M 152 92 L 152 115 L 169 115 L 169 92 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            <CoutureHead cx={161} cy={70} tiltDeg={-4} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            {/* Back leg */}
            <path
              d="M 164 274 C 178 318, 186 364, 180 404 C 174 440, 174 478, 177 514 C 178 521, 186 520, 188 512 C 190 472, 195 436, 198 398 C 202 356, 196 308, 188 266 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Front crossing runway stride leg */}
            <path
              d="M 126 266 C 128 314, 144 364, 157 404 C 164 440, 158 478, 151 516 C 150 523, 159 524, 163 516 C 172 478, 180 438, 176 398 C 170 352, 168 308, 164 274 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Swinging runway arms */}
            <path
              d="M 123 128 C 107 158, 97 198, 92 234 C 89 258, 90 282, 95 302 C 99 308, 105 304, 104 296 C 102 272, 104 248, 109 224 C 115 194, 124 162, 134 142 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 197 132 C 212 160, 222 196, 229 232 C 234 256, 238 278, 236 298 C 234 305, 227 303, 226 294 C 224 272, 220 248, 214 224 C 206 192, 197 162, 187 146 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Tilted runway torso */}
            <path
              d="M 124 126 C 142 117, 180 118, 198 130 C 202 146, 194 170, 186 190 C 179 208, 178 220, 185 236 C 194 254, 197 268, 188 282 C 174 290, 136 288, 126 276 C 120 262, 128 244, 136 226 C 142 210, 140 194, 133 176 C 125 158, 119 140, 124 126 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 161 118 C 159 170, 156 226, 158 284" {...seamProps} strokeDasharray="3.5 2.5" />
            <path d="M 136 218 Q 160 226 184 220" stroke={`url(#${goldGrad})`} strokeWidth={3.2} fill="none" />
            <GoldJoint cx={125} cy={133} r={5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={196} cy={136} r={5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={166} cy={402} r={4.6} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={188} cy={400} r={4.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'pasarela-perfil':
        return (
          <g>
            <GoldFloorRing cx={162} cy={522} rx={56} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            {/* Profile head & elongated neck */}
            <path
              d="M 150 50 C 166 48, 179 58, 178 73 C 177 83, 172 90, 166 95 L 166 116 L 147 116 L 147 93 C 140 86, 138 74, 140 64 C 142 56, 145 51, 150 50 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 144 57 Q 161 45 176 62" fill="none" stroke={`url(#${goldGrad})`} strokeWidth={2.2} strokeLinecap="round" />
            {/* Sculptural side silhouette torso + legs */}
            <path
              d="M 145 116 C 160 116, 178 124, 186 144 C 194 162, 198 178, 188 192 C 178 205, 172 216, 176 232 C 180 250, 186 270, 180 296 C 176 326, 176 364, 175 400 C 174 440, 176 478, 180 512 C 181 520, 168 522, 165 514 C 158 476, 152 436, 150 398 C 145 362, 134 324, 132 288 C 130 264, 138 242, 143 224 C 147 208, 138 192, 134 172 C 131 150, 135 128, 145 116 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Secondary slight-forward stride leg */}
            <path
              d="M 164 294 C 178 332, 194 368, 196 404 C 198 442, 192 480, 190 514 C 189 521, 180 521, 179 514 C 178 478, 179 440, 175 404 C 170 368, 160 334, 154 298 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
              opacity={0.92}
            />
            {/* Profile arm draped back */}
            <path
              d="M 155 134 C 149 172, 144 214, 146 254 C 148 278, 154 298, 160 310 C 164 314, 169 309, 166 300 C 161 282, 158 258, 159 230 C 161 196, 165 162, 166 138 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Gold side seam & waist ribbon */}
            <path d="M 160 120 C 156 172, 154 226, 158 286" {...seamProps} strokeDasharray="3.5 2.5" />
            <path d="M 142 222 Q 160 227 177 222" stroke={`url(#${goldGrad})`} strokeWidth={3.2} fill="none" />
            <GoldJoint cx={159} cy={136} r={5.4} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={153} cy={222} r={4.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={166} cy={402} r={4.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'pasarela-espalda':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={62} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path d="M 151 94 L 151 117 L 169 117 L 169 94 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            <CoutureHead cx={160} cy={72} hasCrownLine={false} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            {/* Arms */}
            <path
              d="M 122 128 C 107 156, 101 194, 102 232 C 103 262, 107 288, 113 308 C 117 314, 123 311, 122 302 C 118 278, 116 250, 117 224 C 119 192, 125 162, 134 142 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 198 128 C 218 152, 232 184, 230 206 C 228 220, 210 236, 192 248 C 186 250, 183 242, 188 237 C 203 225, 215 212, 216 202 C 217 186, 203 160, 188 142 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Back legs */}
            <path
              d="M 126 270 C 122 316, 126 364, 133 402 C 138 440, 141 478, 142 515 C 143 522, 152 522, 154 514 C 156 476, 157 438, 158 398 C 159 356, 159 312, 160 282 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 160 282 C 161 312, 161 356, 162 398 C 163 438, 164 476, 166 514 C 168 522, 177 522, 178 515 C 179 478, 182 440, 187 402 C 194 364, 198 316, 194 270 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Sculpted back torso with scapula & spine line */}
            <path
              d="M 122 126 C 138 117, 182 117, 198 126 C 202 146, 194 172, 187 194 C 182 210, 182 222, 189 238 C 197 256, 201 272, 192 284 C 178 292, 142 292, 128 284 C 119 272, 123 256, 131 238 C 138 222, 138 210, 133 194 C 126 172, 118 146, 122 126 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Dorsal spine golden line & decorative V-back couture seam */}
            <path d="M 160 116 L 160 286" stroke={`url(#${goldGrad})`} strokeWidth={2} />
            <path d="M 134 128 C 142 156, 152 184, 160 218 C 168 184, 178 156, 186 128" {...seamProps} opacity={0.85} />
            <path d="M 134 219 Q 160 227 186 219" stroke={`url(#${goldGrad})`} strokeWidth={3.2} fill="none" />
            <GoldJoint cx={125} cy={133} r={5.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={195} cy={133} r={5.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={222} cy={204} r={4.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={146} cy={400} r={4.4} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={174} cy={400} r={4.4} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'pasarela-danza':
        return (
          <g>
            <GoldFloorRing cx={162} cy={522} rx={64} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path d="M 149 94 L 151 118 L 168 118 L 166 94 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            <CoutureHead cx={155} cy={72} tiltDeg={-10} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            {/* Gracefully raised editorial left arm */}
            <path
              d="M 122 132 C 94 122, 68 106, 56 80 C 52 72, 58 64, 66 70 C 80 86, 102 104, 130 118 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Extended sweeping right arm */}
            <path
              d="M 194 132 C 222 146, 250 166, 268 192 C 274 200, 268 208, 260 202 C 240 182, 214 164, 188 148 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Fluid sweeping legs */}
            <path
              d="M 134 270 C 122 316, 114 364, 118 406 C 120 442, 126 480, 131 515 C 133 522, 142 522, 144 514 C 143 476, 142 438, 144 402 C 148 360, 158 314, 165 280 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 164 280 C 176 320, 196 364, 206 404 C 212 440, 206 478, 196 515 C 194 522, 204 523, 208 516 C 220 478, 228 438, 223 398 C 216 352, 204 308, 194 268 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Curved flowing torso */}
            <path
              d="M 124 128 C 142 117, 178 118, 195 130 C 199 148, 190 172, 184 192 C 180 208, 182 222, 191 238 C 200 256, 202 270, 192 282 C 176 290, 142 288, 132 276 C 124 262, 132 244, 138 226 C 144 208, 141 190, 132 172 C 124 154, 119 140, 124 128 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 159 119 C 162 172, 162 226, 162 284" {...seamProps} strokeDasharray="3.5 2.5" />
            <path d="M 138 218 Q 162 226 186 220" stroke={`url(#${goldGrad})`} strokeWidth={3.2} fill="none" />
            <GoldJoint cx={125} cy={132} r={5.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={193} cy={134} r={5.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={86} cy={104} r={4.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={232} cy={165} r={4.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={131} cy={404} r={4.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={213} cy={402} r={4.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'pasarela-sentada':
        return (
          <g>
            {/* Ornate gilded atelier stool */}
            <ellipse cx={146} cy={520} rx={72} ry={8} fill="rgba(22,12,4,0.22)" />
            <rect x={92} y={338} width={104} height={10} rx={5} fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={1.1} />
            <path d="M 106 348 L 96 516 M 182 348 L 192 516 M 144 348 L 144 510" stroke={`url(#${goldGrad})`} strokeWidth={4.5} strokeLinecap="round" />
            <path d="M 100 448 L 188 448" stroke={`url(#${goldGrad})`} strokeWidth={2.5} />
            {/* Neck & Head */}
            <path d="M 134 114 L 136 138 L 153 138 L 151 114 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            <CoutureHead cx={142} cy={92} tiltDeg={5} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            {/* Seated legs gracefully angled & crossed */}
            <path
              d="M 124 316 C 154 312, 198 318, 224 334 C 234 342, 232 356, 222 374 C 206 408, 194 452, 186 508 C 185 516, 174 516, 173 508 C 176 456, 184 406, 196 364 C 172 356, 138 354, 118 344 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 140 330 C 176 334, 212 344, 234 364 C 244 374, 240 390, 232 410 C 222 442, 216 476, 216 512 C 216 520, 206 520, 204 512 C 200 474, 202 436, 208 394 C 184 378, 152 368, 128 354 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Seated torso */}
            <path
              d="M 112 146 C 128 136, 166 138, 178 150 C 182 172, 174 202, 168 228 C 164 246, 164 264, 172 284 C 178 302, 174 326, 156 338 C 132 346, 108 340, 102 320 C 98 300, 108 274, 116 250 C 122 232, 118 212, 112 192 C 107 174, 106 158, 112 146 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Arm resting gracefully on thigh */}
            <path
              d="M 114 152 C 102 186, 104 226, 120 264 C 134 294, 160 314, 184 322 C 192 324, 195 316, 187 311 C 166 300, 146 280, 134 254 C 122 224, 121 188, 128 160 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 145 140 C 144 196, 141 254, 142 332" {...seamProps} strokeDasharray="3.5 2.5" />
            <path d="M 114 252 Q 142 260 168 252" stroke={`url(#${goldGrad})`} strokeWidth={3.2} fill="none" />
            <GoldJoint cx={118} cy={154} r={5.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={124} cy={258} r={4.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={222} cy={352} r={4.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={231} cy={376} r={4.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      /* ==================== 3. EDITORIAL MASCULINO ==================== */
      case 'hombre-clasico':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={68} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path d="M 148 92 L 148 116 L 172 116 L 172 92 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            <CoutureHead cx={160} cy={68} rx={19.5} ry={25} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            {/* Masculine arms */}
            <path
              d="M 108 128 C 92 162, 86 206, 86 248 C 86 276, 90 300, 95 318 C 100 324, 108 320, 108 310 C 105 286, 104 256, 106 226 C 108 192, 114 162, 122 144 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 212 128 C 228 162, 234 206, 234 248 C 234 276, 230 300, 225 318 C 220 324, 212 320, 212 310 C 215 286, 216 256, 214 226 C 212 192, 206 162, 198 144 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Athletic legs */}
            <path
              d="M 122 276 C 120 322, 124 368, 130 406 C 134 442, 136 478, 136 514 C 137 522, 150 522, 152 514 C 154 476, 155 438, 156 402 C 157 360, 158 318, 159 286 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 161 286 C 162 318, 163 360, 164 402 C 165 438, 166 476, 168 514 C 170 522, 183 522, 184 514 C 184 478, 186 442, 190 406 C 196 368, 200 322, 198 276 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Broad masculine torso */}
            <path
              d="M 108 126 C 130 115, 190 115, 212 126 C 218 148, 210 184, 200 212 C 194 232, 194 254, 198 276 C 198 288, 180 294, 160 294 C 140 294, 122 288, 122 276 C 126 254, 126 232, 120 212 C 110 184, 102 148, 108 126 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 160 116 L 160 292" {...seamProps} strokeDasharray="4 2.5" />
            <path d="M 116 176 Q 160 184 204 176" {...seamProps} opacity={0.8} />
            <path d="M 124 240 Q 160 246 196 240" stroke={`url(#${goldGrad})`} strokeWidth={3.6} fill="none" />
            <GoldJoint cx={111} cy={136} r={6} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={209} cy={136} r={6} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={96} cy={228} r={4.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={224} cy={228} r={4.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={143} cy={404} r={5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={177} cy={404} r={5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'hombre-paso':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={68} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path d="M 148 92 L 148 116 L 170 116 L 170 92 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            <CoutureHead cx={158} cy={68} rx={19} ry={24.5} tiltDeg={3} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            {/* Left arm bent with hand near pocket */}
            <path
              d="M 110 130 C 92 162, 86 198, 92 224 C 98 242, 114 256, 130 264 C 136 265, 140 256, 134 251 C 122 242, 110 230, 108 218 C 105 198, 112 166, 124 146 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Right relaxed arm */}
            <path
              d="M 208 130 C 224 162, 232 204, 230 246 C 228 274, 224 298, 218 314 C 213 320, 206 316, 206 306 C 209 282, 211 254, 210 226 C 208 194, 202 164, 194 146 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Editorial stride legs */}
            <path
              d="M 122 276 C 120 322, 126 368, 132 406 C 136 444, 134 480, 132 514 C 132 522, 146 522, 148 514 C 152 476, 156 440, 158 402 C 160 360, 160 318, 160 286 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 162 284 C 174 322, 188 364, 198 404 C 204 440, 204 478, 202 514 C 202 522, 215 522, 216 514 C 218 476, 222 438, 218 398 C 212 356, 202 314, 196 274 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* 3/4 masculine torso */}
            <path
              d="M 110 126 C 132 116, 188 116, 208 128 C 214 150, 206 184, 197 212 C 192 232, 192 254, 196 276 C 194 288, 178 294, 158 294 C 138 294, 122 288, 122 276 C 126 254, 126 232, 120 212 C 110 184, 104 148, 110 126 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 152 118 L 154 292" {...seamProps} strokeDasharray="4 2.5" />
            <path d="M 124 240 Q 158 247 194 240" stroke={`url(#${goldGrad})`} strokeWidth={3.6} fill="none" />
            <GoldJoint cx={112} cy={136} r={5.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={206} cy={138} r={5.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={99} cy={222} r={4.6} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={145} cy={404} r={5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={208} cy={402} r={5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'hombre-espalda':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={68} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path d="M 148 92 L 148 116 L 172 116 L 172 92 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            <CoutureHead cx={160} cy={68} rx={19.5} ry={25} hasCrownLine={false} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            <path
              d="M 106 128 C 90 162, 85 206, 86 248 C 87 276, 91 300, 96 318 C 101 324, 108 320, 108 310 C 106 286, 105 256, 107 226 C 109 192, 114 162, 122 144 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 214 128 C 230 162, 235 206, 234 248 C 233 276, 229 300, 224 318 C 219 324, 212 320, 212 310 C 214 286, 215 256, 213 226 C 211 192, 206 162, 198 144 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 122 276 C 120 322, 124 368, 130 406 C 134 442, 136 478, 136 514 C 137 522, 150 522, 152 514 C 154 476, 155 438, 156 402 C 157 360, 158 318, 159 286 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 161 286 C 162 318, 163 360, 164 402 C 165 438, 166 476, 168 514 C 170 522, 183 522, 184 514 C 184 478, 186 442, 190 406 C 196 368, 200 322, 198 276 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 106 126 C 128 115, 192 115, 214 126 C 220 148, 212 186, 201 214 C 195 234, 195 256, 198 276 C 198 288, 180 294, 160 294 C 140 294, 122 288, 122 276 C 125 256, 125 234, 119 214 C 108 186, 100 148, 106 126 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Tailoring back yoke & dorsal line */}
            <path d="M 160 116 L 160 292" stroke={`url(#${goldGrad})`} strokeWidth={2} />
            <path d="M 114 150 Q 160 160 206 150" stroke={`url(#${goldGrad})`} strokeWidth={2.2} fill="none" />
            <path d="M 124 240 Q 160 246 196 240" stroke={`url(#${goldGrad})`} strokeWidth={3.4} fill="none" />
            <GoldJoint cx={110} cy={136} r={5.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={210} cy={136} r={5.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={143} cy={404} r={5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={177} cy={404} r={5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'hombre-perfil':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={58} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path
              d="M 150 44 C 167 42, 181 54, 180 70 C 179 81, 174 88, 168 94 L 168 116 L 146 116 L 146 92 C 139 84, 137 72, 139 60 C 141 51, 144 45, 150 44 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 144 52 Q 162 40 178 58" fill="none" stroke={`url(#${goldGrad})`} strokeWidth={2.2} strokeLinecap="round" />
            <path
              d="M 142 116 C 164 116, 186 126, 192 150 C 197 174, 192 204, 186 232 C 182 254, 186 278, 184 304 C 182 340, 180 374, 178 408 C 176 444, 178 480, 182 514 C 183 522, 166 523, 163 514 C 156 476, 152 440, 148 404 C 144 366, 138 326, 136 286 C 134 256, 136 226, 134 196 C 131 164, 132 132, 142 116 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 152 138 C 148 182, 148 228, 152 272 C 155 294, 160 310, 166 318 C 171 322, 176 316, 172 306 C 167 288, 165 264, 166 234 C 168 198, 170 166, 168 140 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 160 120 L 160 286" {...seamProps} strokeDasharray="4 2.5" />
            <path d="M 136 236 Q 160 241 186 236" stroke={`url(#${goldGrad})`} strokeWidth={3.4} fill="none" />
            <GoldJoint cx={160} cy={140} r={6} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={158} cy={234} r={4.6} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={164} cy={406} r={5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      /* ==================== 4. ARTICULADOS MADERA & ORO ==================== */
      case 'articulado-frontal':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={64} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            {/* Segmented artist lay-figure with gleaming 24k brass ball joints */}
            <CoutureHead cx={160} cy={70} rx={18} ry={24} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            <GoldJoint cx={160} cy={104} r={8.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            {/* Upper chest block */}
            <path
              d="M 120 122 C 138 114, 182 114, 200 122 L 188 198 C 174 206, 146 206, 132 198 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Waist golden sphere */}
            <GoldJoint cx={160} cy={215} r={14} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            {/* Pelvis block */}
            <path
              d="M 132 232 C 146 226, 174 226, 188 232 L 194 274 C 178 286, 142 286, 126 274 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Articulated arms: upper + elbow ball + forearm + wrist ball + hand */}
            {[
              { sx: 112, ex: 98, wx: 94, side: -1 },
              { sx: 208, ex: 222, wx: 226, side: 1 },
            ].map(({ sx, ex, wx, side }) => (
              <g key={side}>
                <path
                  d={`M ${sx - 7} 140 L ${sx + 7} 140 L ${ex + 6} 214 L ${ex - 6} 214 Z`}
                  fill={`url(#${bodyGrad})`}
                  stroke={finish.bodyStroke}
                  strokeWidth={1.25}
                />
                <path
                  d={`M ${ex - 5.5} 226 L ${ex + 5.5} 226 L ${wx + 4.5} 292 L ${wx - 4.5} 292 Z`}
                  fill={`url(#${bodyGrad})`}
                  stroke={finish.bodyStroke}
                  strokeWidth={1.25}
                />
                <ellipse cx={wx} cy={312} rx={6} ry={13} fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
                <GoldJoint cx={sx} cy={132} r={9.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
                <GoldJoint cx={ex} cy={220} r={7.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
                <GoldJoint cx={wx} cy={296} r={5.4} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
              </g>
            ))}
            {/* Articulated legs: hip + thigh + knee + calf + ankle + foot */}
            {[
              { hx: 141, kx: 144, ax: 145 },
              { hx: 179, kx: 176, ax: 175 },
            ].map(({ hx, kx, ax }) => (
              <g key={hx}>
                <path
                  d={`M ${hx - 12} 288 L ${hx + 12} 288 L ${kx + 9} 388 L ${kx - 9} 388 Z`}
                  fill={`url(#${bodyGrad})`}
                  stroke={finish.bodyStroke}
                  strokeWidth={1.25}
                />
                <path
                  d={`M ${kx - 8.5} 404 L ${kx + 8.5} 404 L ${ax + 6} 498 L ${ax - 6} 498 Z`}
                  fill={`url(#${bodyGrad})`}
                  stroke={finish.bodyStroke}
                  strokeWidth={1.25}
                />
                <ellipse cx={ax} cy={516} rx={9} ry={5.5} fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
                <GoldJoint cx={hx} cy={282} r={10} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
                <GoldJoint cx={kx} cy={396} r={8.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
                <GoldJoint cx={ax} cy={504} r={6} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
              </g>
            ))}
            <path d="M 160 116 L 160 202" {...seamProps} strokeDasharray="3 2.5" />
          </g>
        );

      case 'articulado-dinamico':
        return (
          <g>
            <GoldFloorRing cx={162} cy={522} rx={72} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <CoutureHead cx={154} cy={70} rx={18} ry={24} tiltDeg={-8} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            <GoldJoint cx={157} cy={104} r={8.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path
              d="M 118 124 C 138 114, 180 114, 198 124 L 188 198 C 174 206, 148 206, 134 198 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <GoldJoint cx={162} cy={215} r={13.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path
              d="M 134 232 C 148 226, 176 226, 190 232 L 196 274 C 180 286, 144 286, 128 274 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Extended dynamic left arm */}
            <path d="M 110 132 L 68 184 L 78 194 L 120 144 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 68 188 L 46 250 L 57 254 L 78 194 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <ellipse cx={48} cy={266} rx={6} ry={12} transform="rotate(18 48 266)" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            {/* Raised right arm */}
            <path d="M 206 130 L 254 114 L 250 101 L 200 118 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 254 112 L 284 72 L 274 64 L 244 104 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <ellipse cx={284} cy={58} rx={6} ry={12} transform="rotate(34 284 58)" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            {/* Dynamic striding articulated legs */}
            <path d="M 132 284 L 154 288 L 136 392 L 116 388 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 118 400 L 134 402 L 116 502 L 103 498 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <ellipse cx={108} cy={514} rx={10} ry={5.5} fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />

            <path d="M 170 286 L 192 282 L 216 388 L 196 394 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 198 402 L 214 398 L 226 500 L 212 502 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <ellipse cx={222} cy={516} rx={10} ry={5.5} fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />

            {/* Golden ball joints */}
            <GoldJoint cx={112} cy={134} r={9.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={72} cy={190} r={7} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={52} cy={254} r={5.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={204} cy={126} r={9.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={250} cy={108} r={7} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={278} cy={68} r={5.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={142} cy={282} r={9.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={126} cy={394} r={8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={109} cy={504} r={5.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={180} cy={282} r={9.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={206} cy={396} r={8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={219} cy={504} r={5.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'articulado-medio':
        return (
          <g>
            <GoldPedestalBase goldGrad={goldGrad} goldStroke={finish.goldDeep} poleTopY={356} width={114} />
            <GoldNeckFinial goldGrad={goldGrad} goldStroke={finish.goldDeep} cx={160} y={76} />
            {/* Dressmaker bust + full articulated wood & gold arms */}
            <path
              d="M 142 96 L 142 114 C 122 122, 102 132, 98 148 C 96 164, 106 184, 114 204 C 120 220, 120 236, 116 250 C 110 272, 96 298, 98 324 C 100 344, 122 355, 160 356 C 198 355, 220 344, 222 324 C 224 298, 210 272, 204 250 C 200 236, 200 220, 206 204 C 214 184, 224 164, 222 148 C 218 132, 198 122, 178 114 L 178 96 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Articulated left arm bent gracefully */}
            <path d="M 92 148 L 62 222 L 76 228 L 106 156 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 68 232 L 104 282 L 114 274 L 80 224 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <ellipse cx={118} cy={286} rx={7} ry={13} transform="rotate(-48 118 286)" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            {/* Articulated right arm slightly out */}
            <path d="M 228 148 L 254 224 L 240 228 L 214 156 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 248 234 L 258 312 L 245 314 L 235 236 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <ellipse cx={254} cy={328} rx={6.5} ry={13} fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            {/* Gold joints & couture seams */}
            <path d="M 160 114 L 160 355" {...seamProps} strokeDasharray="4 2.5" />
            <path d="M 116 248 Q 160 256 204 248" stroke={`url(#${goldGrad})`} strokeWidth={4} fill="none" />
            <GoldJoint cx={98} cy={148} r={10} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={70} cy={226} r={7.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={109} cy={278} r={5.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={222} cy={148} r={10} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={245} cy={228} r={7.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={252} cy={314} r={5.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'articulado-giro':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={62} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <CoutureHead cx={168} cy={70} rx={17.5} ry={24} tiltDeg={12} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            <GoldJoint cx={162} cy={104} r={8.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path
              d="M 126 122 C 144 114, 184 115, 200 126 L 188 198 C 174 206, 148 206, 134 198 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <GoldJoint cx={160} cy={215} r={13.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path
              d="M 134 232 C 148 226, 174 226, 188 232 L 194 274 C 178 286, 144 286, 128 274 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Hand raised gracefully toward collarbone */}
            <path d="M 120 138 L 96 208 L 108 214 L 132 146 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 102 214 L 144 166 L 152 174 L 112 222 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            {/* Right arm trailing elegantly */}
            <path d="M 198 138 L 222 214 L 210 218 L 188 144 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 218 224 L 230 296 L 218 298 L 207 226 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            {/* Crossed legs */}
            <path d="M 132 286 L 154 286 L 166 392 L 146 394 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 148 402 L 164 402 L 154 502 L 140 502 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 168 286 L 190 286 L 188 392 L 170 392 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <path d="M 172 402 L 188 402 L 192 502 L 178 502 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.25} />
            <GoldJoint cx={124} cy={136} r={9} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={104} cy={214} r={7} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={196} cy={138} r={9} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={215} cy={220} r={7} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={142} cy={282} r={9.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={179} cy={282} r={9.5} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={156} cy={396} r={8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={180} cy={396} r={8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={147} cy={504} r={5.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={185} cy={504} r={5.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      /* ==================== 5. CURVY & PLUS COUTURE ==================== */
      case 'curvy-diosa':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={68} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path d="M 150 92 L 150 116 L 170 116 L 170 92 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            <CoutureHead cx={160} cy={70} rx={19.5} ry={25} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            {/* Left arm on curvy hip */}
            <path
              d="M 118 128 C 94 154, 78 186, 80 208 C 82 224, 102 242, 124 252 C 131 254, 134 245, 128 240 C 112 228, 98 214, 98 202 C 98 186, 112 160, 128 144 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Right arm relaxed */}
            <path
              d="M 202 128 C 222 158, 232 198, 230 236 C 228 266, 224 290, 218 308 C 213 314, 206 310, 207 301 C 211 278, 213 250, 212 222 C 210 190, 202 162, 192 144 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Sculpted curvy legs */}
            <path
              d="M 112 276 C 110 324, 120 368, 132 406 C 138 442, 141 478, 142 515 C 143 522, 154 522, 156 514 C 158 474, 159 436, 160 398 C 161 356, 160 314, 160 288 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 160 288 C 160 314, 159 356, 160 398 C 161 436, 162 474, 164 514 C 166 522, 177 522, 178 515 C 179 478, 182 442, 188 406 C 200 368, 210 324, 208 276 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Full hourglass curvy couture torso */}
            <path
              d="M 118 126 C 138 116, 182 116, 202 126 C 212 148, 208 176, 196 196 C 186 212, 184 222, 194 238 C 208 258, 216 276, 206 292 C 190 302, 130 302, 114 292 C 104 276, 112 258, 126 238 C 136 222, 134 212, 124 196 C 112 176, 108 148, 118 126 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 160 116 L 160 298" {...seamProps} strokeDasharray="3.5 2.5" />
            <path d="M 134 126 C 122 164, 134 202, 136 224 C 134 256, 122 278, 126 294" {...seamProps} />
            <path d="M 186 126 C 198 164, 186 202, 184 224 C 186 256, 198 278, 194 294" {...seamProps} />
            <path d="M 130 222 Q 160 230 190 222" stroke={`url(#${goldGrad})`} strokeWidth={3.6} fill="none" />
            <GoldJoint cx={120} cy={134} r={5.4} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={200} cy={134} r={5.4} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={88} cy={204} r={4.4} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={146} cy={404} r={4.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={174} cy={404} r={4.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'curvy-pasarela':
        return (
          <g>
            <GoldFloorRing cx={160} cy={522} rx={68} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <path d="M 150 92 L 150 116 L 169 116 L 169 92 Z" fill={`url(#${bodyGrad})`} stroke={finish.bodyStroke} strokeWidth={1.2} />
            <CoutureHead cx={158} cy={70} rx={19} ry={24.5} tiltDeg={-5} bodyGrad={bodyGrad} bodyStroke={finish.bodyStroke} goldGrad={goldGrad} goldStroke={finish.goldDeep} goldMid={finish.goldMid} />
            {/* 3/4 walking curvy legs */}
            <path
              d="M 164 282 C 182 324, 194 368, 190 406 C 186 442, 186 478, 188 514 C 189 521, 199 521, 201 512 C 204 474, 210 436, 212 398 C 216 354, 210 308, 200 272 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 116 274 C 118 322, 138 368, 152 406 C 160 442, 154 478, 147 515 C 146 523, 157 524, 161 516 C 172 478, 182 438, 178 398 C 172 352, 170 310, 166 280 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Arms */}
            <path
              d="M 120 128 C 100 158, 90 196, 86 234 C 84 260, 86 284, 92 302 C 96 308, 104 304, 103 296 C 101 272, 102 246, 107 220 C 114 190, 122 160, 132 144 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 200 132 C 222 154, 238 184, 236 208 C 234 224, 216 242, 196 254 C 190 256, 186 248, 192 242 C 208 230, 220 216, 220 204 C 220 188, 206 164, 190 146 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Curvy 3/4 torso */}
            <path
              d="M 120 126 C 140 116, 182 118, 202 130 C 210 150, 206 178, 194 198 C 184 214, 182 224, 192 240 C 206 258, 212 276, 200 292 C 184 300, 132 298, 118 286 C 108 270, 116 252, 128 234 C 138 218, 136 204, 126 188 C 114 170, 112 146, 120 126 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 154 118 C 150 172, 148 228, 152 294" {...seamProps} strokeDasharray="3.5 2.5" />
            <path d="M 130 222 Q 160 232 190 224" stroke={`url(#${goldGrad})`} strokeWidth={3.6} fill="none" />
            <GoldJoint cx={121} cy={135} r={5.4} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={198} cy={138} r={5.4} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={228} cy={206} r={4.4} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            <GoldJoint cx={164} cy={402} r={4.8} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
          </g>
        );

      case 'curvy-busto':
        return (
          <g>
            <GoldTripodStand goldGrad={goldGrad} goldStroke={finish.goldDeep} poleTopY={362} />
            <GoldNeckFinial goldGrad={goldGrad} goldStroke={finish.goldDeep} cx={160} y={76} crown />
            <path
              d="M 142 96 L 142 115 C 118 122, 92 135, 86 156 C 81 176, 98 196, 110 214 C 122 230, 124 242, 118 254 C 108 276, 74 298, 76 328 C 78 348, 112 361, 160 364 C 208 361, 242 348, 244 328 C 246 298, 212 276, 202 254 C 196 242, 198 230, 210 214 C 222 196, 239 176, 234 156 C 228 135, 202 122, 178 115 L 178 96 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path
              d="M 94 174 C 114 154, 144 158, 160 180 C 176 158, 206 154, 226 174"
              fill="none"
              stroke={`url(#${goldGrad})`}
              strokeWidth={2.8}
              strokeLinecap="round"
            />
            <path d="M 160 116 L 160 362" {...seamProps} strokeDasharray="4 2.5" />
            <path d="M 134 124 C 120 172, 134 218, 132 252 C 126 292, 108 326, 112 356" {...seamProps} />
            <path d="M 186 124 C 200 172, 186 218, 188 252 C 194 292, 212 326, 208 356" {...seamProps} />
            <path d="M 118 250 Q 160 260 202 250" stroke={`url(#${goldGrad})`} strokeWidth={4.6} fill="none" />
            <circle cx={160} cy={255} r={5} fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={1} />
          </g>
        );

      /* ==================== 6. INFANTIL & ACCESORIOS ==================== */
      case 'infantil-clasico':
        return (
          <g>
            <GoldTripodStand goldGrad={goldGrad} goldStroke={finish.goldDeep} poleTopY={358} baseY={510} />
            <GoldNeckFinial goldGrad={goldGrad} goldStroke={finish.goldDeep} cx={160} y={122} />
            {/* Child proportions dress form */}
            <path
              d="M 145 142 L 145 156 C 128 162, 108 172, 104 188 C 102 204, 108 228, 110 254 C 112 282, 104 314, 108 338 C 112 352, 132 358, 160 359 C 188 358, 208 352, 212 338 C 216 314, 208 282, 210 254 C 212 228, 218 204, 216 188 C 212 172, 192 162, 175 156 L 175 142 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            <path d="M 160 156 L 160 358" {...seamProps} strokeDasharray="3.5 2.5" />
            <path d="M 136 164 C 134 220, 134 290, 134 354" {...seamProps} opacity={0.8} />
            <path d="M 184 164 C 186 220, 186 290, 186 354" {...seamProps} opacity={0.8} />
            <path d="M 110 254 Q 160 262 210 254" stroke={`url(#${goldGrad})`} strokeWidth={3.8} fill="none" />
            <circle cx={160} cy={258} r={4.2} fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={0.9} />
            <ellipse cx={108} cy={196} rx={6.5} ry={14} transform="rotate(-8 108 196)" fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={0.9} opacity={0.85} />
            <ellipse cx={212} cy={196} rx={6.5} ry={14} transform="rotate(8 212 196)" fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={0.9} opacity={0.85} />
          </g>
        );

      case 'mano-dorada':
        return (
          <g>
            <GoldPedestalBase goldGrad={goldGrad} goldStroke={finish.goldDeep} poleTopY={416} baseY={512} width={118} />
            {/* Wrist cuff */}
            <path
              d="M 128 416 C 128 386, 126 356, 120 330 C 110 296, 102 266, 106 234 C 110 218, 122 216, 128 228 L 128 118 C 128 106, 144 106, 145 118 L 147 210 L 154 96 C 155 84, 171 84, 172 96 L 172 208 L 182 108 C 183 96, 199 98, 198 110 L 194 214 L 208 136 C 211 124, 226 128, 223 140 L 209 246 C 206 286, 200 326, 194 358 C 190 382, 190 400, 190 416 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Elegant thumb extending left */}
            <path
              d="M 118 320 C 96 296, 76 266, 68 238 C 64 224, 78 216, 87 228 C 98 244, 110 264, 124 278 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Gold articulated knuckle rings & jewelry bracelet */}
            <path d="M 124 388 Q 160 398 194 388" stroke={`url(#${goldGrad})`} strokeWidth={6} fill="none" strokeLinecap="round" />
            <path d="M 125 376 Q 160 384 193 376" stroke={finish.goldDeep} strokeWidth={1.1} fill="none" />
            {[
              [136, 168], [136, 214],
              [162, 152], [162, 208],
              [188, 164], [186, 214],
              [213, 186], [206, 230],
              [84, 254], [108, 286],
            ].map(([jx, jy], idx) => (
              <GoldJoint key={idx} cx={jx} cy={jy} r={4.2} goldGrad={goldGrad} goldStroke={finish.goldDeep} />
            ))}
            {/* Sculptural golden palm guide lines */}
            <path d="M 122 284 Q 160 274 202 288" {...seamProps} opacity={0.75} />
            <path d="M 160 232 L 160 368" {...seamProps} strokeDasharray="3.5 2.5" opacity={0.75} />
          </g>
        );

      case 'cabeza-sombrerero':
      default:
        return (
          <g>
            <GoldPedestalBase goldGrad={goldGrad} goldStroke={finish.goldDeep} poleTopY={398} baseY={514} width={128} />
            {/* Shoulders & classical millinery collar bust */}
            <path
              d="M 88 386 C 98 352, 122 334, 138 320 L 138 258 C 122 246, 108 220, 106 184 C 104 128, 128 84, 166 84 C 204 84, 224 122, 222 164 C 221 182, 228 194, 224 204 C 221 212, 216 214, 214 224 C 212 240, 204 252, 192 260 L 192 318 C 208 332, 226 352, 234 386 C 216 398, 190 402, 160 402 C 130 402, 104 398, 88 386 Z"
              fill={`url(#${bodyGrad})`}
              stroke={finish.bodyStroke}
              strokeWidth={strokeW}
            />
            {/* Delicate golden millinery hat-size measurement band & profile curves */}
            <path
              d="M 107 154 C 138 140, 188 140, 222 152"
              fill="none"
              stroke={`url(#${goldGrad})`}
              strokeWidth={4.2}
              strokeLinecap="round"
            />
            <path
              d="M 107 154 C 138 140, 188 140, 222 152"
              fill="none"
              stroke={finish.goldDeep}
              strokeWidth={1}
              strokeDasharray="2 4"
            />
            {/* Sculpted facial & crown meridian lines in gold */}
            <path d="M 166 85 C 176 146, 178 214, 172 268" {...seamProps} strokeDasharray="3.5 2.5" opacity={0.82} />
            <path d="M 134 102 C 142 152, 144 210, 144 258" {...seamProps} opacity={0.62} />
            {/* Collarbone gold filigree necklace detail */}
            <path
              d="M 122 332 Q 162 356 202 332"
              fill="none"
              stroke={`url(#${goldGrad})`}
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            <circle cx={162} cy={345} r={5} fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={1} />
            {/* Crown finial ornament on top */}
            <circle cx={166} cy={80} r={4.5} fill={`url(#${goldGrad})`} stroke={finish.goldDeep} strokeWidth={0.9} />
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 320 560"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bodyGrad} x1="12%" y1="8%" x2="88%" y2="92%">
          <stop offset="0%" stopColor={finish.bodyLight} />
          <stop offset="52%" stopColor={finish.bodyMid} />
          <stop offset="100%" stopColor={finish.bodyShadow} />
        </linearGradient>
        <linearGradient id={goldGrad} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={finish.goldLight} />
          <stop offset="46%" stopColor={finish.goldMid} />
          <stop offset="100%" stopColor={finish.goldDeep} />
        </linearGradient>
      </defs>
      <g
        opacity={traceOpacity}
        transform={flipped ? 'translate(320 0) scale(-1 1)' : undefined}
      >
        {renderModel()}
      </g>
    </svg>
  );
};

/**
 * Renders any rendered MannequinArtSvg node to a crisp 960x1680 transparent PNG data URL
 * so it can be inserted onto notebook spreads or downloaded as a studio reference asset.
 */
export async function renderMannequinSvgToPng(
  svgEl: SVGSVGElement,
  width = 960,
  height = 1680
): Promise<string> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const serialized = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo renderizar el maniquí'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas no disponible');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
