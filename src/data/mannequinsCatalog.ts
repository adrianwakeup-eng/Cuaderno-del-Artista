export type MannequinCategory =
  | 'bustos'
  | 'pasarela'
  | 'masculino'
  | 'articulados';

export type MannequinFinishId =
  | 'marfil-oro'
  | 'obsidiana-oro'
  | 'nogal-laton'
  | 'boceto-oro';

export interface MannequinFinish {
  id: MannequinFinishId;
  name: string;
  subtitle: string;
  swatchBody: string;
  swatchGold: string;
  /** CSS filter applied to photorealistic mannequin previews */
  previewFilter: string;
  /** Optional tint color passed to 3D sculpted GLB mannequins */
  model3DColor: string;
  isSketch?: boolean;
}

export interface MannequinItem {
  id: string;
  name: string;
  pose: string;
  category: MannequinCategory;
  idealFor: string;
  defaultWidthPx: number;
  /** Photorealistic studio transparent WebP cutout */
  imageSrc?: string;
  /** Sculpted 3D studio mannequin rendered via WebGL PBR */
  model3D?: {
    gender: 'male' | 'female';
    yawDeg: number;
  };
  /** Small badge shown on the luxury card */
  badge?: string;
}

export const MANNEQUIN_CATEGORIES: Array<{
  id: 'todos' | MannequinCategory;
  label: string;
}> = [
  { id: 'todos', label: 'Todos' },
  { id: 'bustos', label: 'Bustos Alta Costura' },
  { id: 'pasarela', label: 'Pasarela Femenina' },
  { id: 'masculino', label: 'Editorial Masculino' },
  { id: 'articulados', label: 'Articulados & 3D' },
];

export const MANNEQUIN_FINISHES: MannequinFinish[] = [
  {
    id: 'marfil-oro',
    name: 'Atelier Original',
    subtitle: 'Fotografía real de lino marfil, madera tallada y oro 24k',
    swatchBody: '#EFE1CA',
    swatchGold: '#E6BD63',
    previewFilter: 'none',
    model3DColor: 'natural',
  },
  {
    id: 'obsidiana-oro',
    name: 'Obsidiana & Oro',
    subtitle: 'Acabado ébano aterciopelado conservando brillos dorados',
    swatchBody: '#24201E',
    swatchGold: '#F2C96B',
    previewFilter: 'brightness(0.42) contrast(1.38) saturate(0.72)',
    model3DColor: '#251E1B',
  },
  {
    id: 'nogal-laton',
    name: 'Nogal & Latón',
    subtitle: 'Tono cálido de madera nogal con herrajes de latón antiguo',
    swatchBody: '#8E5C36',
    swatchGold: '#E8C26E',
    previewFilter: 'sepia(0.42) brightness(0.84) contrast(1.12) saturate(1.22)',
    model3DColor: 'wood',
  },
  {
    id: 'boceto-oro',
    name: 'Boceto Calco Oro',
    subtitle: 'Plantilla dorada translúcida para diseñar prendas encima',
    swatchBody: 'rgba(246, 224, 178, 0.28)',
    swatchGold: '#D8A648',
    previewFilter: 'sepia(0.88) saturate(1.35) brightness(1.06) contrast(0.92)',
    model3DColor: '#D6B174',
    isSketch: true,
  },
];

export const MANNEQUINS_CATALOG: MannequinItem[] = [
  // 1. Bustos de Alta Costura (4 — Fotografías de estudio con herrajes oro 24k)
  {
    id: 'busto-imperial',
    name: 'Busto Imperial Francés',
    pose: 'Frontal clásico · Pedestal trípode oro 24k',
    category: 'bustos',
    idealFor: 'Blusas, tops, corsés y escotes tejidos',
    defaultWidthPx: 210,
    imageSrc: '/maniquies/busto-imperial.webp',
    badge: 'Lino & Oro 24k',
  },
  {
    id: 'busto-tres-cuartos',
    name: 'Busto Esculpido ¾',
    pose: 'Giro tres cuartos · Cinta métrica dorada',
    category: 'bustos',
    idealFor: 'Chales, capas, cuellos drapeados y bufandas',
    defaultWidthPx: 210,
    imageSrc: '/maniquies/busto-tres-cuartos.webp',
    badge: 'Seda & Latón',
  },
  {
    id: 'busto-corse',
    name: 'Busto Corsé Victoriano',
    pose: 'Cintura entallada · Corona de filigrana',
    category: 'bustos',
    idealFor: 'Corsés crochet, corpiños y vestidos de gala',
    defaultWidthPx: 210,
    imageSrc: '/maniquies/busto-corse.webp',
    badge: 'Corona 24k',
  },
  {
    id: 'busto-sastre',
    name: 'Busto Sastre Masculino',
    pose: 'Madera tallada · Líneas doradas y trípode',
    category: 'bustos',
    idealFor: 'Camisas, chalecos, guayaberas y cárdigans',
    defaultWidthPx: 215,
    imageSrc: '/maniquies/busto-sastre.webp',
    badge: 'Roble & Oro',
  },

  // 2. Pasarela Femenina (5 — Fotografías de estudio cuerpo completo)
  {
    id: 'pasarela-clasica',
    name: 'Pasarela Clásica',
    pose: 'Contrapposto · Mano en cadera y juntas oro',
    category: 'pasarela',
    idealFor: 'Vestidos midi, conjuntos y siluetas de gala',
    defaultWidthPx: 205,
    imageSrc: '/maniquies/pasarela-clasica.webp',
    badge: 'Porcelana & Oro',
  },
  {
    id: 'pasarela-danza',
    name: 'Silueta Fluida Editorial',
    pose: 'Brazo elevado · Filigrana y juntas 24k',
    category: 'pasarela',
    idealFor: 'Mangas acampanadas, ponchos, kimonos y flecos',
    defaultWidthPx: 215,
    imageSrc: '/maniquies/pasarela-danza.webp',
    badge: 'Editorial 24k',
  },
  {
    id: 'pasarela-perfil',
    name: 'Perfil Escultural',
    pose: 'Vista lateral elegante · Costuras doradas',
    category: 'pasarela',
    idealFor: 'Capas, mangas abullonadas y caída lateral',
    defaultWidthPx: 195,
    imageSrc: '/maniquies/pasarela-perfil.webp',
    badge: 'Perfil HD',
  },
  {
    id: 'pasarela-espalda',
    name: 'Espalda Alta Costura',
    pose: 'Vista posterior · Columna dorsal en oro 24k',
    category: 'pasarela',
    idealFor: 'Espaldas descubiertas, lazos y trenzas crochet',
    defaultWidthPx: 205,
    imageSrc: '/maniquies/pasarela-espalda.webp',
    badge: 'Dorsal Oro',
  },
  {
    id: 'pasarela-sentada',
    name: 'Pose Sentada Atelier',
    pose: 'Sentada sobre taburete dorado parisino',
    category: 'pasarela',
    idealFor: 'Faldas amplias, mantas y cárdigans largos',
    defaultWidthPx: 215,
    imageSrc: '/maniquies/pasarela-sentada.webp',
    badge: 'Taburete 24k',
  },

  // 3. Editorial Masculino (5 — Fotografías de estudio Haute Couture en nogal, lino belga y oro 24k)
  {
    id: 'hombre-paso',
    name: 'Paso Editorial ¾ Madera & Oro',
    pose: 'Nogal tallado · Mano en cadera y juntas 24k',
    category: 'masculino',
    idealFor: 'Cárdigans, sobrecamisas, chalecos y pantalones',
    defaultWidthPx: 210,
    imageSrc: '/maniquies/hombre-paso.webp',
    badge: 'Nogal & Oro 24k',
  },
  {
    id: 'hombre-3d-frontal',
    name: 'Atelier Masculino · Frontal',
    pose: 'Nogal europeo tallado · Costuras e ingletes en oro 24k',
    category: 'masculino',
    idealFor: 'Suéteres, camisas botánicas y conjuntos completos',
    defaultWidthPx: 210,
    imageSrc: '/maniquies/hombre-frontal.webp',
    badge: 'Nogal & Oro 24k',
  },
  {
    id: 'hombre-3d-tres-cuartos',
    name: 'Atelier Masculino · Giro ¾ Lino',
    pose: 'Lino belga crema, nogal tallado y cinturón oro 24k',
    category: 'masculino',
    idealFor: 'Chaquetas patchwork, enguatadas y abrigos de autor',
    defaultWidthPx: 210,
    imageSrc: '/maniquies/hombre-tres-cuartos.webp',
    badge: 'Lino & Nogal',
  },
  {
    id: 'hombre-3d-perfil',
    name: 'Atelier Masculino · Perfil',
    pose: 'Vista lateral 90° · Nogal satinado y junta dorsal 24k',
    category: 'masculino',
    idealFor: 'Siluetas rectas, cuellos polo y mangas raglán',
    defaultWidthPx: 200,
    imageSrc: '/maniquies/hombre-perfil.webp',
    badge: 'Perfil Nogal',
  },
  {
    id: 'hombre-3d-espalda',
    name: 'Atelier Masculino · Espalda',
    pose: 'Vista posterior 180° · Espina dorsal en oro 24k',
    category: 'masculino',
    idealFor: 'Capuchas, espaldas caladas y trenzados',
    defaultWidthPx: 210,
    imageSrc: '/maniquies/hombre-espalda.webp',
    badge: 'Dorsal 24k',
  },

  // 4. Articulados Clásicos & Escultura Couture 3D Femenina (6)
  {
    id: 'articulado-frontal',
    name: 'Articulado Clásico · Frontal',
    pose: 'Madera tallada · Brazos articulados y trípode bronce',
    category: 'articulados',
    idealFor: 'Estudio anatómico de torsos, sisas y hombros',
    defaultWidthPx: 215,
    imageSrc: '/maniquies/articulado-frontal.webp',
    badge: 'Clásico Atelier',
  },
  {
    id: 'articulado-espalda',
    name: 'Articulado Clásico · Espalda',
    pose: 'Vista posterior tallada · Trípode bronce antiguo',
    category: 'articulados',
    idealFor: 'Diseño de espaldas, escotes y costuras dorsales',
    defaultWidthPx: 215,
    imageSrc: '/maniquies/articulado-espalda.webp',
    badge: 'Clásico Atelier',
  },
  {
    id: 'mujer-3d-frontal',
    name: 'Escultura Couture · Frontal',
    pose: 'Porcelana marfil satinada · Pedestal y cinturón oro 24k',
    category: 'articulados',
    idealFor: 'Vestidos, enterizos y conjuntos a medida',
    defaultWidthPx: 205,
    model3D: { gender: 'female', yawDeg: 0 },
    badge: 'Porcelana & 24k',
  },
  {
    id: 'mujer-3d-tres-cuartos',
    name: 'Escultura Couture · Giro ¾',
    pose: 'Ángulo editorial 38° · Marfil satinado y herraje 24k',
    category: 'articulados',
    idealFor: 'Chales envolventes, vestidos midi y capas',
    defaultWidthPx: 205,
    model3D: { gender: 'female', yawDeg: 38 },
    badge: 'Porcelana & 24k',
  },
  {
    id: 'mujer-3d-perfil',
    name: 'Escultura Couture · Perfil',
    pose: 'Vista lateral 90° · Curvatura anatómica en marfil y oro',
    category: 'articulados',
    idealFor: 'Faldas con vuelo, mangas y siluetas entalladas',
    defaultWidthPx: 195,
    model3D: { gender: 'female', yawDeg: 90 },
    badge: 'Porcelana & 24k',
  },
  {
    id: 'mujer-3d-espalda',
    name: 'Escultura Couture · Espalda',
    pose: 'Vista posterior 180° · Base circular y cuello oro 24k',
    category: 'articulados',
    idealFor: 'Vestidos de espalda abierta y capas tejidas',
    defaultWidthPx: 205,
    model3D: { gender: 'female', yawDeg: 180 },
    badge: 'Porcelana & 24k',
  },
];
