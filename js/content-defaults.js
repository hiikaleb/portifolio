export const CONTENT_SECTION_IDS = [
  'brand',
  'navigation',
  'hero',
  'series',
  'timeline',
  'projects',
  'services',
  'plugins',
  'planos',
  'links',
];

export const PROJECT_CATEGORIES = [
  { slug: 'motion', label: 'Motion Design' },
  { slug: 'documentario', label: 'Documentário' },
  { slug: 'video', label: 'Vídeo' },
  { slug: 'design', label: 'Design' },
  { slug: 'programacao', label: 'Programação' },
];

export const DOWNLOAD_TYPES = [
  { slug: 'pack', label: 'Packs' },
  { slug: 'preset', label: 'Presets' },
  { slug: 'plugin', label: 'Plugins & Scripts' },
  { slug: 'template', label: 'Templates' },
  { slug: 'overlays', label: 'Overlays & SFX' },
  { slug: 'outros', label: 'Outros' },
];

export const COMMUNITY_TOPICS = [
  { slug: 'novidades', label: 'Novidades' },
  { slug: 'bastidores', label: 'Bastidores' },
  { slug: 'dicas', label: 'Dicas & Motion' },
  { slug: 'duvidas', label: 'Dúvidas' },
  { slug: 'showcase', label: 'Showcase' },
];

export function getCommunityTopicLabel(slug) {
  const key = String(slug || '').trim().toLowerCase();
  const found = COMMUNITY_TOPICS.find((t) => t.slug === key);
  return found ? found.label : 'Novidades';
}

export function normalizeProjectCategory(raw) {
  const key = String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const map = {
    motion: 'motion',
    'motion-design': 'motion',
    'motion design': 'motion',
    vfx: 'motion',
    documentario: 'documentario',
    doc: 'documentario',
    video: 'video',
    videos: 'video',
    edicoes: 'video',
    edicao: 'video',
    comerciais: 'video',
    social: 'video',
    design: 'design',
    branding: 'design',
    programacao: 'programacao',
    dev: 'programacao',
    codigo: 'programacao',
    web: 'programacao',
  };
  return map[key] || 'video';
}

export function getProjectCategoryLabel(catSlug) {
  const norm = normalizeProjectCategory(catSlug);
  const found = PROJECT_CATEGORIES.find((c) => c.slug === norm);
  return found ? found.label : 'Vídeo';
}

export function normalizeDownloadType(raw, badge = '') {
  const key = String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (key === 'pack' || key === 'packs' || key === 'pacote' || key === 'pacotes') return 'pack';
  if (key === 'overlays' || key === 'overlay' || key === 'sfx' || key === 'audio' || key === 'assets') return 'overlays';
  if (key === 'plugin' || key === 'plugins' || key === 'script' || key === 'scripts') return 'plugin';
  if (key === 'preset' || key === 'presets') return 'preset';
  if (key === 'template' || key === 'templates' || key === 'mogrt') return 'template';
  if (key === 'outros' || key === 'outro') return 'outros';

  const b = String(badge || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (b.includes('pack')) return 'pack';
  if (b.includes('overlay') || b.includes('sfx') || b.includes('35mm') || b.includes('textura') || b.includes('sound') || b.includes('assets')) return 'overlays';
  if (b.includes('plugin') || b.includes('script')) return 'plugin';
  if (b.includes('preset') || b.includes('lut') || b.includes('color') || b.includes('timeline')) return 'preset';
  if (b.includes('template') || b.includes('mogrt') || b.includes('titulo')) return 'template';
  return 'outros';
}

export function getDownloadTypeLabel(typeSlug) {
  const norm = normalizeDownloadType(typeSlug);
  const found = DOWNLOAD_TYPES.find((t) => t.slug === norm);
  return found ? found.label : 'Outros';
}

export function slugifyProject(text, fallback = 'projeto') {
  const base = String(text || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || String(fallback || 'projeto').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
}

export function normalizeRouteHref(raw, fallback = '/') {
  const val = String(raw || '').trim();
  if (!val) return fallback;
  if (/^(https?:\/\/|mailto:|tel:|#)/i.test(val)) return val;
  const legacyMap = {
    'index.html': '/',
    '/index.html': '/',
    'projetos.html': '/projetos',
    '/projetos.html': '/projetos',
    'servicos.html': '/servicos',
    '/servicos.html': '/servicos',
    'downloads.html': '/downloads',
    '/downloads.html': '/downloads',
    'comunidade.html': '/comunidade',
    '/comunidade.html': '/comunidade',
    'contato.html': '/contato',
    '/contato.html': '/contato',
    'perfil.html': '/perfil',
    '/perfil.html': '/perfil',
    'admin.html': '/admin',
    '/admin.html': '/admin',
  };
  const [pathAndQuery, hash = ''] = val.split('#');
  const [rawPath, query = ''] = pathAndQuery.split('?');
  const mapped = legacyMap[rawPath.toLowerCase()];
  if (mapped) {
    return mapped + (query ? `?${query}` : '') + (hash ? `#${hash}` : '');
  }
  if (!val.startsWith('/')) {
    return '/' + val;
  }
  return val;
}

export const CONTENT_DEFAULTS = {
  brand: {
    section: 'brand',
    siteName: 'hi_kaleb',
    ownerHeadline: 'Adson Kalebe — Editor de Vídeo & Designer',
    ownerSubtitle: 'Edição, motion e design de Barreiras-BA',
    logoUrl: '',
    logoMarkUrl: '/assets/aistudio/HI_LOGO_bf57f0a8.png',
    faviconUrl: '/assets/aistudio/HI_LOGO_bf57f0a8.png',
    accentColor: '#8B5CF6',
    footerTagline: 'Edição, motion e design de Barreiras-BA.',
    footerCopyright: '© 2026 hi_kaleb · Adson Kalebe — Barreiras-BA.',
    footerLegalLinks: [
      { label: 'Solicitar orçamento', href: '/contato' },
      { label: 'Ver projetos', href: '/projetos' },
      { label: 'Serviços', href: '/servicos' },
      { label: 'Comunidade', href: '/comunidade' },
    ],
    metaTitle: 'hi_kaleb — Adson Kalebe · Editor de Vídeo & Designer',
    metaDescription: 'Adson Kalebe — Editor de Vídeo & Designer. Edição, motion design, identidade visual e recursos criativos de Barreiras-BA.',
    ogImage: '',
  },

  navigation: {
    section: 'navigation',
    items: [
      { id: 'home', label: 'Início', href: '/', visible: true },
      { id: 'projetos', label: 'Projetos', href: '/projetos', visible: true },
      { id: 'servicos', label: 'Serviços', href: '/servicos', visible: true },
      { id: 'downloads', label: 'Downloads', href: '/downloads', visible: true },
      { id: 'contato', label: 'Contato', href: '/contato', visible: true },
    ],
    ctaLabel: 'Contratar',
    ctaHref: '/servicos',
    searchPlaceholder: 'Buscar projetos, serviços, downloads...',
  },

  hero: {
    section: 'hero',
    slides: [
      {
        id: 'slide-0',
        kicker: 'PORTFÓLIO CRIATIVO · BARREIRAS-BA',
        title: 'Adson Kalebe — Editor de Vídeo & Designer',
        meta: ['Edição de Vídeo', 'Motion Design', 'Design Visual'],
        destaqueLabel: '',
        desc: 'Edição, motion e design de Barreiras-BA. Projetos pensados para dar ritmo, estética e personalidade a marcas, artistas e criadores.',
        videoSrc: '/media/prompt.mp4',
        imageSrc: '',
        tabLabel: 'Portfólio & Motion',
        ctaPrimaryLabel: 'Ver projetos',
        ctaPrimaryHref: '/projetos',
        ctaSecondaryLabel: 'Falar comigo',
        ctaSecondaryHref: '/contato',
      },
      {
        id: 'slide-1',
        kicker: 'SHOWREEL & SELEÇÃO',
        title: 'Direção Visual & Pós-Produção',
        meta: ['After Effects', 'Premiere Pro', 'Color & Ritmo'],
        destaqueLabel: 'Destaque do Portfólio',
        desc: 'Clipes musicais, documentários, reels comerciais e identidades visuais com acabamento cinematográfico.',
        videoSrc: '/media/hero.mp4',
        imageSrc: '',
        tabLabel: 'Showreel Visual',
        ctaPrimaryLabel: 'Explorar trabalhos',
        ctaPrimaryHref: '/projetos',
        ctaSecondaryLabel: 'Ver serviços',
        ctaSecondaryHref: '/servicos',
      },
    ],
    ctaPrimaryLabel: 'Ver projetos',
    ctaPrimaryHref: '/projetos',
    ctaSecondaryLabel: 'Falar comigo',
    ctaSecondaryHref: '/contato',
    spotlightKicker: 'BIBLIOTECA CRIATIVA',
    spotlightTitle: 'Recursos & Presets',
    spotlightText: 'Presets, scripts, templates e ferramentas usadas no meu fluxo diário de edição e motion.',
    spotlightCta: 'Ver downloads',
    spotlightHref: '/downloads',
  },

  series: {
    section: 'series',
    featuredRowTitle: 'Seleção em destaque',
    highlightsTitle: 'Destaques do Portfólio',
    highlightsCta: 'Ver mais',
    stats: [],
    categories: [
      {
        id: 'cat-0',
        title: 'Edição & Narrativa',
        lessons: [
          { title: 'Projeto 01', desc: 'Descrição do projeto', img: '' },
          { title: 'Projeto 02', desc: 'Descrição do projeto', img: '' },
          { title: 'Projeto 03', desc: 'Descrição do projeto', img: '' },
          { title: 'Projeto 04', desc: 'Descrição do projeto', img: '' },
          { title: 'Projeto 05', desc: 'Descrição do projeto', img: '' },
          { title: 'Projeto 06', desc: 'Descrição do projeto', img: '' },
        ],
      },
    ],
  },

  timeline: {
    section: 'timeline',
    heroTitle: 'Edição Frame a Frame.',
    heroSubtitle: 'Cada corte, transição e ajuste de cor pensado para dar ritmo e personalidade ao vídeo.',
    autoRotate: true,
    rotationMode: 'manual',
    avoidConsecutiveCategory: false,
    fadeDurationMs: 600,
    allowDrag: true,
    items: [
      {
        id: 'demo-alpine-gt',
        slug: 'projeto-01',
        title: 'Alpine GT — Speed Ramp & Sound Design',
        description: 'Comercial automotivo com curvas agressivas de velocidade (380% para 75%), inserções macro e desenho sonoro em camadas.',
        client: 'Porsche Motorsport Regional',
        resolution: '3840 × 2160',
        fps: 24,
        tools: 'Premiere Pro, After Effects, DaVinci Resolve',
        projectApp: 'premiere',
        sourceType: 'mp4',
        videoUrl: '/media/prompt.mp4',
        posterUrl: '/assets/timeline/reel_automotive_commercial_1796065133760.jpg',
        excerptStartSec: 0,
        excerptEndSec: 12,
        category: 'Motion Design',
        order: 0,
        active: true,
        showInHero: true,
        fadeDurationMs: 600,
        timelineCuts: [
          { id: 'c1', track: 'V2', label: 'Macro Watch Insert', startSec: 3.6, endSec: 6.4, color: 'amber', effects: ['Lumetri Color', 'Gaussian Blur', 'Vinheta'] },
          { id: 'c2', track: 'V1', label: 'A004_Curva_Wide', startSec: 0, endSec: 4.2, color: 'blue', effects: ['Lumetri Color', 'Warp Stabilizer'] },
          { id: 'c3', track: 'V1', label: 'A007_SpeedRamp_380%', startSec: 4.2, endSec: 8.8, color: 'violet', effects: ['Time Remapping', 'RSMB Motion Blur', 'Lumetri Color'] },
          { id: 'c4', track: 'V1', label: 'A012_Final_TailLight', startSec: 8.8, endSec: 12, color: 'blue', effects: ['Lumetri Color', 'Deep Glow'] },
          { id: 'c5', track: 'A1', label: 'Score_Analog_128BPM', startSec: 0, endSec: 12, color: 'emerald', effects: ['Parametric EQ', 'Multiband Compressor'] },
        ],
        timelineMarkers: [
          { id: 'm1', timeSec: 0.5, label: 'Dolly Digital', note: 'Abertura com curva Bezier 100% → 114%.' },
          { id: 'm2', timeSec: 3.6, label: 'J-Cut Macro', note: 'Inserção mecânica sincronizada ao transiente.' },
          { id: 'm3', timeSec: 6.4, label: 'Speed Ramp 380%', note: 'Aceleração na reta seguida de slow motion.' },
        ],
        timelineKeyframes: [
          { id: 'k1', timeSec: 0.4, track: 'V1', param: 'Escala', value: 100 },
          { id: 'k2', timeSec: 3.6, track: 'V2', param: 'Opacidade', value: 100 },
          { id: 'k3', timeSec: 5.8, track: 'V1', param: 'Velocidade', value: 380 },
          { id: 'k4', timeSec: 10.6, track: 'V1', param: 'Escala', value: 112 },
        ],
      },
      {
        id: 'demo-mestre-torrefador',
        slug: 'projeto-03',
        title: 'Mestre Torrefador — Mini-Doc & L-Cuts',
        description: 'Documentário intimista com cortes em L-Cut para fluidez de entrevista, som ambiente orgânico e gradação quente em tungstênio.',
        client: 'Origem Café Especial',
        resolution: '4096 × 2160',
        fps: 24,
        tools: 'Premiere Pro, Audition, Lumetri Color',
        projectApp: 'premiere',
        sourceType: 'mp4',
        videoUrl: '/media/hero.mp4',
        posterUrl: '/assets/timeline/reel_documentary_portrait_1796065134620.jpg',
        excerptStartSec: 0,
        excerptEndSec: 14,
        category: 'Documentário',
        order: 1,
        active: true,
        showInHero: true,
        fadeDurationMs: 600,
        timelineCuts: [
          { id: 'dc1', track: 'V2', label: 'B-Roll Grãos & Vapor', startSec: 5.2, endSec: 9.0, color: 'amber', effects: ['Lumetri Color', 'FilmConvert', 'Vinheta'] },
          { id: 'dc2', track: 'V1', label: 'CAM_A_Entrevista_01', startSec: 0, endSec: 6.5, color: 'blue', effects: ['Lumetri Color', 'Sharpen'] },
          { id: 'dc3', track: 'V1', label: 'CAM_A_Detalhe_02', startSec: 6.5, endSec: 14, color: 'blue', effects: ['Lumetri Color', 'Transform'] },
          { id: 'dc4', track: 'A1', label: 'Diálogo Boom + Cello', startSec: 0, endSec: 14, color: 'emerald', effects: ['DeNoise', 'Parametric EQ'] },
        ],
        timelineMarkers: [
          { id: 'dm1', timeSec: 1.2, label: 'Push-in Lento', note: 'Aproximação imperceptível 100% → 107%.' },
          { id: 'dm2', timeSec: 5.2, label: 'L-Cut Narrativo', note: 'Imagem vai para B-Roll mantendo a voz contínua.' },
        ],
        timelineKeyframes: [
          { id: 'dk1', timeSec: 0.8, track: 'V1', param: 'Escala', value: 100 },
          { id: 'dk2', timeSec: 5.2, track: 'V2', param: 'Opacidade', value: 100 },
          { id: 'dk3', timeSec: 12.2, track: 'V1', param: 'Escala', value: 107 },
        ],
      },
      {
        id: 'demo-luz-bruta',
        slug: 'projeto-02',
        title: 'Luz Bruta — Cortes no Beat & Strobes',
        description: 'Videoclipe de alta energia editado nos transientes da bateria com punch-ins de escala e pulsos de exposição no refrão.',
        client: 'Selo Bruto Records',
        resolution: '3840 × 2160',
        fps: 30,
        tools: 'Premiere Pro, After Effects',
        projectApp: 'premiere',
        sourceType: 'mp4',
        videoUrl: '/media/prompt.mp4',
        posterUrl: '/assets/timeline/reel_music_video_stage_1796065134935.jpg',
        excerptStartSec: 0,
        excerptEndSec: 10,
        category: 'Normal',
        order: 2,
        active: true,
        showInHero: true,
        fadeDurationMs: 600,
        timelineCuts: [
          { id: 'mc1', track: 'V2', label: 'Adjustment Strobe +0.5EV', startSec: 4.5, endSec: 7.2, color: 'amber', effects: ['Deep Glow', 'S_Flicker', 'Exposure'] },
          { id: 'mc2', track: 'V1', label: 'STAGE_Wide_Beam', startSec: 0, endSec: 4.5, color: 'violet', effects: ['Lumetri Color', 'Halation'] },
          { id: 'mc3', track: 'V1', label: 'STAGE_PunchIn_145%', startSec: 4.5, endSec: 7.5, color: 'amber', effects: ['Transform', 'S_Shake', 'Directional Blur'] },
          { id: 'mc4', track: 'V1', label: 'STAGE_Outro', startSec: 7.5, endSec: 10, color: 'blue', effects: ['Lumetri Color', 'Black & White'] },
          { id: 'mc5', track: 'A1', label: 'Master_LuzBruta_24bit', startSec: 0, endSec: 10, color: 'emerald', effects: ['Hard Limiter'] },
        ],
        timelineMarkers: [
          { id: 'mm1', timeSec: 2.0, label: 'Strobe Snare', note: 'Pulso de luz em 4 frames no contratempo.' },
          { id: 'mm2', timeSec: 4.5, label: 'Drop do Refrão', note: 'Salto de escala 156% → 138% no primeiro beat.' },
        ],
        timelineKeyframes: [
          { id: 'mk1', timeSec: 2.0, track: 'V1', param: 'Exposição', value: 120 },
          { id: 'mk2', timeSec: 4.5, track: 'V2', param: 'Escala', value: 156 },
          { id: 'mk3', timeSec: 8.8, track: 'V1', param: 'Escala', value: 100 },
        ],
      },
      {
        id: 'demo-chronos-macro',
        slug: 'projeto-06',
        title: 'Chronos — Campanha Macro & Motion',
        description: 'Filme de produto focado em engenharia relojoeira, transições invisíveis e keyframes de rotação milimétrica.',
        client: 'Maison Horlogère',
        resolution: '3840 × 2160',
        fps: 60,
        tools: 'After Effects, Mocha Pro',
        projectApp: 'aftereffects',
        sourceType: 'mp4',
        videoUrl: '/media/hero.mp4',
        posterUrl: '/assets/timeline/reel_broll_macro_lens_1796065134814.jpg',
        excerptStartSec: 0,
        excerptEndSec: 11,
        category: 'Motion Design',
        order: 3,
        active: true,
        showInHero: true,
        fadeDurationMs: 600,
        timelineCuts: [
          { id: 'ae-wc0', track: 'V3', label: 'Camera_3D_Null_Control', startSec: 0, endSec: 11, color: 'violet', effects: ['Motion Tile', 'Expressão AE'] },
          { id: 'ae-wc1', track: 'V2', label: 'Tipografia_3D_Comp', startSec: 2.8, endSec: 8.2, color: 'amber', effects: ['Drop Shadow', 'Deep Glow', 'Turbulent Displace'] },
          { id: 'ae-wc2', track: 'V1', label: 'MACRO_Escapement_01.mov', startSec: 0, endSec: 5.5, color: 'blue', effects: ['Lumetri Color', 'Unsharp Mask'] },
          { id: 'ae-wc3', track: 'V1', label: 'MACRO_Dial_Sweep.mov', startSec: 5.5, endSec: 11, color: 'violet', effects: ['Transform', 'Optical Flares', 'RSMB Motion Blur'] },
          { id: 'ae-wc4', track: 'A1', label: 'Foley_Tick_Design.wav', startSec: 0, endSec: 11, color: 'emerald', effects: ['Studio Reverb', 'Parametric EQ'] },
        ],
        timelineMarkers: [
          { id: 'wm1', timeSec: 3.0, label: 'Match Cut Engrenagem', note: 'Alinhamento de rotação entre dois planos macro.' },
          { id: 'wm2', timeSec: 7.4, label: 'Pico Deep Glow', note: 'Acentuação especular nos ponteiros.' },
        ],
        timelineKeyframes: [
          { id: 'wk1', timeSec: 1.0, track: 'V1', param: 'Rotação', value: -2 },
          { id: 'wk2', timeSec: 5.5, track: 'V2', param: 'Escala', value: 114 },
          { id: 'wk3', timeSec: 9.8, track: 'V1', param: 'Rotação', value: 0 },
        ],
      },
    ],
  },

  projects: {
    section: 'projects',
    heroTitle: 'Projetos & Direção Visual',
    heroSubtitle: 'Seleção de motion design, documentários, vídeos, design e programação criados por Adson Kalebe (hi_kaleb).',
    items: [
      {
        id: 'proj-1',
        slug: 'projeto-01',
        title: 'Projeto 01',
        description: 'Descrição do projeto',
        category: 'motion',
        tools: 'After Effects · Cinema 4D',
        thumb: '',
        videoUrl: '/media/prompt.mp4',
        link: '/contato',
      },
      {
        id: 'proj-2',
        slug: 'projeto-02',
        title: 'Projeto 02',
        description: 'Descrição do projeto',
        category: 'video',
        tools: 'Premiere Pro · DaVinci Resolve',
        thumb: '',
        videoUrl: '/media/hero.mp4',
        link: '/contato',
      },
      {
        id: 'proj-3',
        slug: 'projeto-03',
        title: 'Projeto 03',
        description: 'Descrição do projeto',
        category: 'documentario',
        tools: 'Premiere Pro · Audition · DaVinci Resolve',
        thumb: '',
        videoUrl: '/media/prompt.mp4',
        link: '/contato',
      },
      {
        id: 'proj-4',
        slug: 'projeto-04',
        title: 'Projeto 04',
        description: 'Descrição do projeto',
        category: 'design',
        tools: 'Illustrator · Photoshop · Figma',
        thumb: '',
        videoUrl: '',
        link: '/contato',
      },
      {
        id: 'proj-5',
        slug: 'projeto-05',
        title: 'Projeto 05',
        description: 'Descrição do projeto',
        category: 'programacao',
        tools: 'JavaScript · HTML · CSS · Firebase',
        thumb: '',
        videoUrl: '',
        link: '/contato',
      },
      {
        id: 'proj-6',
        slug: 'projeto-06',
        title: 'Projeto 06',
        description: 'Descrição do projeto',
        category: 'motion',
        tools: 'After Effects · Illustrator',
        thumb: '',
        videoUrl: '/media/hero.mp4',
        link: '/contato',
      },
      {
        id: 'proj-7',
        slug: 'projeto-07',
        title: 'Projeto 07',
        description: 'Descrição do projeto',
        category: 'documentario',
        tools: 'DaVinci Resolve · Premiere Pro',
        thumb: '',
        videoUrl: '',
        link: '/contato',
      },
      {
        id: 'proj-8',
        slug: 'projeto-08',
        title: 'Projeto 08',
        description: 'Descrição do projeto',
        category: 'video',
        tools: 'Premiere Pro · After Effects',
        thumb: '',
        videoUrl: '',
        link: '/contato',
      },
      {
        id: 'proj-9',
        slug: 'projeto-09',
        title: 'Projeto 09',
        description: 'Descrição do projeto',
        category: 'design',
        tools: 'Figma · Photoshop',
        thumb: '',
        videoUrl: '',
        link: '/contato',
      },
      {
        id: 'proj-10',
        slug: 'projeto-10',
        title: 'Projeto 10',
        description: 'Descrição do projeto',
        category: 'programacao',
        tools: 'TypeScript · Node.js · ExtendScript',
        thumb: '',
        videoUrl: '',
        link: '/contato',
      },
    ],
  },

  services: {
    section: 'services',
    heroTitle: 'Serviços de Edição & Design',
    heroSubtitle: 'Produção visual sob medida para marcas, criadores e artistas — com atendimento direto de Barreiras-BA para todo o Brasil.',
    bannerHeadline: 'Tem um projeto para tirar do papel?',
    bannerSub: 'Envie sua ideia ou referência e receba uma proposta personalizada pelo Discord.',
    bannerCtaLabel: 'Pedir orçamento no Discord',
    bannerCtaHref: '/contato',
    items: [
      {
        id: 'srv-1',
        title: 'Edição de Vídeo & Reels',
        description: 'Cortes dinâmicos, ritmo musical, legendas animadas e retenção para YouTube, Reels e TikTok.',
        icon: 'film',
        price: 'A partir de R$ 150',
        badge: 'ENTREGA RÁPIDA · 48H',
        features: ['Color grading básico', 'Sound design imersivo', 'Versão horizontal + vertical'],
        ctaLabel: 'Pedir orçamento',
        ctaHref: '',
      },
      {
        id: 'srv-2',
        title: 'Motion Design & Vinhetas',
        description: 'Animação de logotipo, pacotes gráficos para canais, lower thirds e vídeos explicativos.',
        icon: 'sparkles',
        price: 'Sob consulta',
        badge: 'AFTER EFFECTS · 4K',
        features: ['Arquivo em alta resolução', 'Transições personalizadas', 'Canal alpha transparente'],
        ctaLabel: 'Pedir orçamento',
        ctaHref: '',
      },
      {
        id: 'srv-3',
        title: 'Identidade Visual & Design',
        description: 'Design de marca, capas de lançamento, social media e direção de arte consistente.',
        icon: 'palette',
        price: 'Sob consulta',
        badge: 'BRANDING & DESIGN',
        features: ['Manual e paleta de cores', 'Templates editáveis', 'Peças para redes sociais'],
        ctaLabel: 'Pedir orçamento',
        ctaHref: '',
      },
      {
        id: 'srv-4',
        title: 'Documentário & Clipes',
        description: 'Montagem narrativa, ritmo emocional, tratamento de cor e acabamento cinematográfico.',
        icon: 'wand',
        price: 'Sob consulta',
        badge: 'PÓS-PRODUÇÃO AVANÇADA',
        features: ['Narrativa e sound design', 'Color grading cinematográfico', 'Finalização em 4K'],
        ctaLabel: 'Pedir orçamento',
        ctaHref: '',
      },
      {
        id: 'srv-5',
        title: 'Pós-Produção Comercial',
        description: 'Vídeos publicitários, lançamentos e institucionais pensados para converter e posicionar marcas.',
        icon: 'video',
        price: 'Pacotes mensais',
        badge: 'EMPRESAS & MARCAS',
        features: ['Adaptação para tráfego pago', 'Trilha e mixagem limpa', 'Suporte direto no projeto'],
        ctaLabel: 'Pedir orçamento',
        ctaHref: '',
      },
      {
        id: 'srv-6',
        title: 'Thumbnails & Key Visual',
        description: 'Capas chamativas para YouTube, Spotify Canvas e materiais gráficos de alta conversão.',
        icon: 'layers',
        price: 'A partir de R$ 80',
        badge: 'DESIGN DE IMPACTO',
        features: ['Tratamento de imagem', 'Composição de luz e cor', 'Variações para teste A/B'],
        ctaLabel: 'Pedir orçamento',
        ctaHref: '',
      },
    ],
  },

  plugins: {
    section: 'plugins',
    modalTitle: 'Biblioteca de Downloads & Packs',
    modalSubtitle: 'Packs completos, presets, plugins, templates e overlays organizados para acelerar suas edições e entregas.',
    modalPrimaryCta: 'Abrir página de downloads',
    modalPrimaryHref: '/downloads',
    cardBadge: 'PACKS & FERRAMENTAS · WIN / MAC',
    cardTitle: 'Packs & Recursos hi_kaleb',
    cardDesc: 'Coleção organizada com packs de edição, presets para After Effects, plugins, templates e overlays 4K.',
    items: [
      {
        id: 'dl-1',
        name: 'Kaleb Motion & Shake Pack',
        type: 'pack',
        program: 'After Effects',
        version: 'v2.1',
        size: '48.2 MB',
        date: '2026-04-12',
        downloadsCount: 248,
        badge: 'PACK · AFTER EFFECTS',
        desc: 'Pack completo com shakes orgânicos, transições e presets de ritmo para clipes e reels.',
        fileUrl: '/contato',
        versions: [
          { version: 'v2.1', date: '2026-04-12', size: '48.2 MB', notes: 'Novos shakes suaves e compatibilidade AE 2025/2026', fileUrl: '/contato' },
          { version: 'v2.0', date: '2026-02-05', size: '41.8 MB', notes: 'Controle de intensidade em 1 slider', fileUrl: '/contato' },
          { version: 'v1.0', date: '2025-10-18', size: '29.4 MB', notes: 'Versão inicial do pack', fileUrl: '/contato' },
        ],
      },
      {
        id: 'dl-2',
        name: 'Pack Texturas & Overlays 35mm',
        type: 'pack',
        program: 'Qualquer editor',
        version: 'v3.0',
        size: '142 MB',
        date: '2026-04-08',
        downloadsCount: 318,
        badge: 'PACK · 4K PRORES',
        desc: 'Pack de overlays de película, light leaks anamórficos, dust e grão orgânico de filme em 4K.',
        fileUrl: '/contato',
        versions: [
          { version: 'v3.0', date: '2026-04-08', size: '142 MB', notes: 'Novos scans em 4K ProRes e burn transitions', fileUrl: '/contato' },
          { version: 'v2.0', date: '2025-09-10', size: '98 MB', notes: 'Adicionados light leaks anamórficos', fileUrl: '/contato' },
        ],
      },
      {
        id: 'dl-3',
        name: 'Kaleb Timeline Helper',
        type: 'plugin',
        program: 'After Effects',
        version: 'v1.5',
        size: '3.6 MB',
        date: '2026-04-04',
        downloadsCount: 312,
        badge: 'SCRIPT / PLUGIN',
        desc: 'Painel compacto para alinhar keyframes, marcadores de batida e layers no After Effects.',
        fileUrl: '/contato',
        versions: [
          { version: 'v1.5', date: '2026-04-04', size: '3.6 MB', notes: 'Atalho rápido de marcador por BPM', fileUrl: '/contato' },
          { version: 'v1.1', date: '2026-01-20', size: '3.2 MB', notes: 'Correção de interface em monitores 4K', fileUrl: '/contato' },
          { version: 'v1.0', date: '2025-11-11', size: '2.9 MB', notes: 'Lançamento inicial', fileUrl: '/contato' },
        ],
      },
      {
        id: 'dl-4',
        name: 'Violet Glow & Halation Preset',
        type: 'preset',
        program: 'After Effects · Premiere',
        version: 'v1.4',
        size: '4.8 MB',
        date: '2026-03-22',
        downloadsCount: 189,
        badge: 'PRESET · FX',
        desc: 'Brilho cinematográfico com controle fino de destaque, difusão e suavidade.',
        fileUrl: '/contato',
        versions: [
          { version: 'v1.4', date: '2026-03-22', size: '4.8 MB', notes: 'Preset adicional de halation 35mm', fileUrl: '/contato' },
          { version: 'v1.0', date: '2025-12-02', size: '3.9 MB', notes: 'Lançamento inicial', fileUrl: '/contato' },
        ],
      },
      {
        id: 'dl-5',
        name: 'Títulos Cinéticos Essentials',
        type: 'template',
        program: 'Premiere Pro',
        version: 'v1.2',
        size: '28.5 MB',
        date: '2026-03-14',
        downloadsCount: 274,
        badge: 'MOGRT · PREMIERE',
        desc: 'Modelos de títulos e lower thirds editáveis diretamente no Premiere Pro.',
        fileUrl: '/contato',
        versions: [
          { version: 'v1.2', date: '2026-03-14', size: '28.5 MB', notes: 'Mais 6 variações verticais para Reels', fileUrl: '/contato' },
          { version: 'v1.0', date: '2025-11-28', size: '21.0 MB', notes: 'Primeira coleção com 12 títulos', fileUrl: '/contato' },
        ],
      },
      {
        id: 'dl-6',
        name: 'Sound Design & Impactos SFX',
        type: 'overlays',
        program: 'Qualquer editor',
        version: 'v1.8',
        size: '84.0 MB',
        date: '2026-03-02',
        downloadsCount: 221,
        badge: 'SFX · WAV 24-BIT',
        desc: 'Whooshes, risers, hits graves e texturas sonoras prontas para cortar no tempo da música.',
        fileUrl: '/contato',
        versions: [
          { version: 'v1.8', date: '2026-03-02', size: '84.0 MB', notes: 'Mais 35 impactos e transições secas', fileUrl: '/contato' },
          { version: 'v1.0', date: '2025-11-01', size: '54.0 MB', notes: 'Lançamento inicial', fileUrl: '/contato' },
        ],
      },
      {
        id: 'dl-7',
        name: 'Motion Deck — Template de Portfólio',
        type: 'template',
        program: 'After Effects',
        version: 'v1.1',
        size: '19.4 MB',
        date: '2026-01-30',
        downloadsCount: 134,
        badge: 'TEMPLATE · AE',
        desc: 'Projeto-base organizado para montar showreels e apresentações visuais com rapidez.',
        fileUrl: '/contato',
        versions: [
          { version: 'v1.1', date: '2026-01-30', size: '19.4 MB', notes: 'Controlador global de cores adicionado', fileUrl: '/contato' },
          { version: 'v1.0', date: '2025-10-01', size: '17.2 MB', notes: 'Versão inicial', fileUrl: '/contato' },
        ],
      },
      {
        id: 'dl-8',
        name: 'Cinema LUTs & Grade Base',
        type: 'preset',
        program: 'DaVinci Resolve · Premiere',
        version: 'v1.3',
        size: '11.2 MB',
        date: '2026-01-18',
        downloadsCount: 162,
        badge: 'COLOR · LUT',
        desc: 'LUTs contrastados com preservação de tons de pele para documentários e clipes musicais.',
        fileUrl: '/contato',
        versions: [
          { version: 'v1.3', date: '2026-01-18', size: '11.2 MB', notes: 'Suporte a Sony S-Log3 e Rec.709', fileUrl: '/contato' },
        ],
      },
    ],
  },

  planos: {
    section: 'planos',
    packSubtitle: 'Recursos selecionados por Adson Kalebe',
    packDescription: 'Acervo com overlays, efeitos sonoros, presets, texturas e projetos-base para acelerar edições e entregas comerciais.',
    packPrimaryCta: 'Ver downloads',
    packPrimaryHref: '/downloads',
    packSecondaryCta: 'Falar no Discord',
    packSecondaryHref: '/contato',
    padraoLabel: 'Pacote Edição Express',
    padraoPrice: 'R$ 150',
    premiumLabel: 'Direção & Motion Mensal',
    premiumPrice: 'Sob consulta',
    normalPrice: 'Sob consulta',
    normalTag: 'projeto avulso',
    pixPrice: 'R$ 150',
    pixTag: 'por vídeo curto',
    ctaLabel: 'Solicitar orçamento',
    ctaHref: '/contato',
    bottomHeadline: 'Vamos criar\nalgo juntos?',
    bottomCtaLabel: 'Falar no Discord',
  },

  links: {
    section: 'links',
    discordUrl: 'https://discord.gg/hikaleb',
    discordHandle: '@hi_kaleb',
    instagramUrl: 'https://www.instagram.com/hi_kaleb',
    instagramHandle: '@hi_kaleb',
    linkedinUrl: 'https://www.linkedin.com/in/adsonkalebe',
    linkedinHandle: 'linkedin.com/in/adsonkalebe',
    githubUrl: 'https://github.com/hikaleb',
    githubHandle: 'github.com/hikaleb',
    youtubeUrl: 'https://www.youtube.com/@hi_kaleb',
    email: 'adsonkalebe@gmail.com',
    channelUrl: 'https://discord.gg/hikaleb',
    channelTitle: 'Comunidade & Novidades',
    channelDesc: 'Acompanhe novos projetos, bastidores de edição, recursos gratuitos e agenda aberta de serviços.',
  },
};

export function cloneContentDefaults() {
  return JSON.parse(JSON.stringify(CONTENT_DEFAULTS));
}
