export type MannequinCategory =
  | 'bustos'
  | 'pasarela'
  | 'masculino'
  | 'articulados'
  | 'curvy'
  | 'detalles';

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
  bodyLight: string;
  bodyMid: string;
  bodyShadow: string;
  bodyStroke: string;
  goldLight: string;
  goldMid: string;
  goldDeep: string;
  isSketch?: boolean;
}

export interface MannequinItem {
  id: string;
  name: string;
  pose: string;
  category: MannequinCategory;
  idealFor: string;
  defaultWidthPx: number;
}

export const MANNEQUIN_CATEGORIES: Array<{
  id: 'todos' | MannequinCategory;
  label: string;
}> = [
  { id: 'todos', label: 'Todos' },
  { id: 'bustos', label: 'Bustos Alta Costura' },
  { id: 'pasarela', label: 'Pasarela Femenina' },
  { id: 'masculino', label: 'Editorial Masculino' },
  { id: 'articulados', label: 'Articulados & Oro' },
  { id: 'curvy', label: 'Curvy Couture' },
  { id: 'detalles', label: 'Infantil & Accesorios' },
];

export const MANNEQUIN_FINISHES: MannequinFinish[] = [
  {
    id: 'marfil-oro',
    name: 'Marfil & Oro 24k',
    subtitle: 'Lino marfil luminoso con herrajes dorados',
    swatchBody: '#F4E8D4',
    swatchGold: '#E6BD63',
    bodyLight: '#FFF9EE',
    bodyMid: '#EBD9BC',
    bodyShadow: '#B99A72',
    bodyStroke: '#7B5A33',
    goldLight: '#FFF3C4',
    goldMid: '#E3B44E',
    goldDeep: '#8E5B13',
  },
  {
    id: 'obsidiana-oro',
    name: 'Obsidiana & Oro',
    subtitle: 'Terciopelo negro imperial con costuras doradas',
    swatchBody: '#24201E',
    swatchGold: '#F2C96B',
    bodyLight: '#49413B',
    bodyMid: '#241F1C',
    bodyShadow: '#0F0C0A',
    bodyStroke: '#D5A74A',
    goldLight: '#FFF5CC',
    goldMid: '#F0C35B',
    goldDeep: '#996414',
  },
  {
    id: 'nogal-laton',
    name: 'Nogal & Latón',
    subtitle: 'Madera satinada de atelier con juntas de latón',
    swatchBody: '#9B6B43',
    swatchGold: '#E8C26E',
    bodyLight: '#C99568',
    bodyMid: '#8F5D37',
    bodyShadow: '#4D2C16',
    bodyStroke: '#381D0D',
    goldLight: '#FFF0BD',
    goldMid: '#DEB04B',
    goldDeep: '#7D4D10',
  },
  {
    id: 'boceto-oro',
    name: 'Boceto Calco Oro',
    subtitle: 'Plantilla translúcida en líneas doradas para dibujar encima',
    swatchBody: 'rgba(246, 224, 178, 0.25)',
    swatchGold: '#D8A648',
    bodyLight: 'rgba(255, 245, 222, 0.28)',
    bodyMid: 'rgba(235, 206, 152, 0.16)',
    bodyShadow: 'rgba(180, 134, 62, 0.22)',
    bodyStroke: '#C58E2E',
    goldLight: '#FFEAA0',
    goldMid: '#D89F38',
    goldDeep: '#8D5A12',
    isSketch: true,
  },
];

export const MANNEQUINS_CATALOG: MannequinItem[] = [
  // 1. Bustos de Alta Costura (4)
  {
    id: 'busto-imperial',
    name: 'Busto Imperial Francés',
    pose: 'Frontal clásico · Pedestal trípode',
    category: 'bustos',
    idealFor: 'Blusas, tops y escotes tejidos',
    defaultWidthPx: 205,
  },
  {
    id: 'busto-tres-cuartos',
    name: 'Busto Esculpido ¾',
    pose: 'Giro tres cuartos · Cinta dorada',
    category: 'bustos',
    idealFor: 'Chales, capas y cuellos drapeados',
    defaultWidthPx: 205,
  },
  {
    id: 'busto-corse',
    name: 'Busto Corsé Victoriano',
    pose: 'Cintura entallada · Corona filigrana',
    category: 'bustos',
    idealFor: 'Corsés crochet, corpiños y vestidos de gala',
    defaultWidthPx: 205,
  },
  {
    id: 'busto-sastre',
    name: 'Busto Sastre Masculino',
    pose: 'Hombros estructurados · Pie latón',
    category: 'bustos',
    idealFor: 'Camisas, chalecos y cárdigans masculinos',
    defaultWidthPx: 215,
  },

  // 2. Pasarela Femenina (6)
  {
    id: 'pasarela-clasica',
    name: 'Pasarela Clásica',
    pose: 'Contrapposto · Mano en cadera',
    category: 'pasarela',
    idealFor: 'Vestidos midi, conjuntos y siluetas de gala',
    defaultWidthPx: 200,
  },
  {
    id: 'pasarela-desfile',
    name: 'Paso de Desfile',
    pose: 'Caminando · Pierna cruzada',
    category: 'pasarela',
    idealFor: 'Vestidos largos con caída y flecos',
    defaultWidthPx: 200,
  },
  {
    id: 'pasarela-perfil',
    name: 'Perfil Escultural',
    pose: 'Vista lateral elegante',
    category: 'pasarela',
    idealFor: 'Capas, mangas abullonadas y escotes laterales',
    defaultWidthPx: 190,
  },
  {
    id: 'pasarela-espalda',
    name: 'Espalda Alta Costura',
    pose: 'Vista posterior · Línea dorsal oro',
    category: 'pasarela',
    idealFor: 'Espaldas descubiertas, lazos y trenzas crochet',
    defaultWidthPx: 200,
  },
  {
    id: 'pasarela-danza',
    name: 'Silueta Fluida Editorial',
    pose: 'Brazo elevado · Movimiento',
    category: 'pasarela',
    idealFor: 'Mangas acampanadas, ponchos y kimonos',
    defaultWidthPx: 215,
  },
  {
    id: 'pasarela-sentada',
    name: 'Pose Sentada Atelier',
    pose: 'Sentada sobre taburete dorado',
    category: 'pasarela',
    idealFor: 'Faldas amplias, mantas y cárdigans largos',
    defaultWidthPx: 215,
  },

  // 3. Editorial Masculino (4)
  {
    id: 'hombre-clasico',
    name: 'Porte Clásico Frontal',
    pose: 'Frontal equilibrado · 8 cabezas',
    category: 'masculino',
    idealFor: 'Suéteres, camisas botánicas y pantalones',
    defaultWidthPx: 210,
  },
  {
    id: 'hombre-paso',
    name: 'Paso Editorial ¾',
    pose: 'Giro relajado · Mano en cadera',
    category: 'masculino',
    idealFor: 'Cárdigans, sobrecamisas y chalecos',
    defaultWidthPx: 210,
  },
  {
    id: 'hombre-espalda',
    name: 'Espalda Sastrería',
    pose: 'Vista posterior · Hombros firmes',
    category: 'masculino',
    idealFor: 'Chaquetas patchwork y capuchas',
    defaultWidthPx: 210,
  },
  {
    id: 'hombre-perfil',
    name: 'Perfil Contemporáneo',
    pose: 'Vista lateral erguida',
    category: 'masculino',
    idealFor: 'Siluetas rectas, cuellos polo y mangas raglán',
    defaultWidthPx: 195,
  },

  // 4. Articulados de Madera & Oro (4)
  {
    id: 'articulado-frontal',
    name: 'Articulado Clásico 24k',
    pose: 'Frontal · Esferas doradas en juntas',
    category: 'articulados',
    idealFor: 'Estudio de proporciones y ajuste de mangas',
    defaultWidthPx: 205,
  },
  {
    id: 'articulado-dinamico',
    name: 'Articulado en Movimiento',
    pose: 'Brazo extendido · Paso dinámico',
    category: 'articulados',
    idealFor: 'Prendas holgadas, flecos y vuelo textil',
    defaultWidthPx: 220,
  },
  {
    id: 'articulado-medio',
    name: 'Medio Cuerpo Articulado',
    pose: 'Torso y brazos móviles sobre pedestal',
    category: 'articulados',
    idealFor: 'Mangas detalladas, puños y hombreras',
    defaultWidthPx: 215,
  },
  {
    id: 'articulado-giro',
    name: 'Articulado Giro ¾',
    pose: 'Mirada sobre el hombro · Pose editorial',
    category: 'articulados',
    idealFor: 'Bufandas, cuellos altos y capas asimétricas',
    defaultWidthPx: 210,
  },

  // 5. Curvy & Plus Couture (3)
  {
    id: 'curvy-diosa',
    name: 'Diosa Curvy Frontal',
    pose: 'Silueta reloj de arena · Mano en cintura',
    category: 'curvy',
    idealFor: 'Vestidos envolventes y tops favorecedores',
    defaultWidthPx: 215,
  },
  {
    id: 'curvy-pasarela',
    name: 'Curvy Pasarela ¾',
    pose: 'Paso elegante tres cuartos',
    category: 'curvy',
    idealFor: 'Conjuntos dos piezas y faldas lápiz tejidas',
    defaultWidthPx: 215,
  },
  {
    id: 'curvy-busto',
    name: 'Busto Curvy Atelier',
    pose: 'Escote corazón · Costuras en oro',
    category: 'curvy',
    idealFor: 'Bralettes, corsés y blusas a medida',
    defaultWidthPx: 215,
  },

  // 6. Infantil & Accesorios (3)
  {
    id: 'infantil-clasico',
    name: 'Maniquí Infantil Atelier',
    pose: 'Proporción infantil · Trípode dorado',
    category: 'detalles',
    idealFor: 'Chambritas, vestiditos y chaquetas de niño',
    defaultWidthPx: 185,
  },
  {
    id: 'mano-dorada',
    name: 'Mano Escultural Dorada',
    pose: 'Mano estilizada con juntas de oro',
    category: 'detalles',
    idealFor: 'Guantes, mitones, puños y joyería tejida',
    defaultWidthPx: 175,
  },
  {
    id: 'cabeza-sombrerero',
    name: 'Cabeza Sombrerero Imperial',
    pose: 'Busto perfil ¾ · Base de latón',
    category: 'detalles',
    idealFor: 'Gorros, boinas, diademas y cuellos calados',
    defaultWidthPx: 185,
  },
];
