import type { LocalizedText } from "@/lib/timeline/types";

export type HomeEvent = { period: LocalizedText; title: LocalizedText; description: LocalizedText };
export type HomeResource = { title: LocalizedText; path: string };
export type GuideLink = { label: LocalizedText; url: string };

export type AccessibilityCopy = {
  skipLink: LocalizedText;
  textSize: LocalizedText;
  decreaseText: LocalizedText;
  increaseText: LocalizedText;
  highContrast: LocalizedText;
  guideButton: LocalizedText;
  guideTitle: LocalizedText;
  guideIntro: LocalizedText;
  guideItems: LocalizedText[];
  guideLinks: GuideLink[];
  guideClose: LocalizedText;
};

export type HomeContent = {
  accessibility: AccessibilityCopy;
  heroEyebrow: LocalizedText;
  heroTitleLead: LocalizedText;
  heroTitleAccent: LocalizedText;
  heroTitleEnd: LocalizedText;
  heroIntro: LocalizedText;
  exploreLabel: LocalizedText;
  shareLabel: LocalizedText;
  photo: { src: string; width: number; height: number; alt: LocalizedText };
  photoCaptionLabel: LocalizedText;
  photoCaption: LocalizedText;
  volumesEyebrow: LocalizedText;
  volumesTitle: LocalizedText;
  timelineEyebrow: LocalizedText;
  timelineTitle: LocalizedText;
  timelineParagraphs: LocalizedText[];
  timelineLinkLabel: LocalizedText;
  timelinePreviewEyebrow: LocalizedText;
  historyEvents: HomeEvent[];
  contributeEyebrow: LocalizedText;
  contributeTitle: LocalizedText;
  contributeBody: LocalizedText;
  contributeButton: LocalizedText;
  researchEyebrow: LocalizedText;
  researchTitle: LocalizedText;
  researchBody: LocalizedText;
  resources: HomeResource[];
};

export const researchPaths = [
  { title: "Research methodology", value: "/research/methodology" },
  { title: "Archive overview and access", value: "/research" },
  { title: "Research and publications", value: "/research/publications" },
] as const;

function t(en: string, es: string, zh: string): LocalizedText {
  return { en, es, zh };
}

const timelineIntro = t(
  "Explore how historical events, policies, and social movements intersect with older adults' lives, experiences, and civic participation.",
  "Explora cómo los acontecimientos históricos, las políticas y los movimientos sociales se entrelazan con la vida, las experiencias y la participación cívica de las personas mayores.",
  "探索历史事件、政策和社会运动如何与长者的人生、经历和公民参与交织在一起。",
);

export const homeDefaults: HomeContent = {
  accessibility: {
    skipLink: t("Skip to main content", "Saltar al contenido principal", "跳到主要内容"),
    textSize: t("Text size", "Tamaño del texto", "文字大小"),
    decreaseText: t("Decrease text size", "Reducir el tamaño del texto", "缩小文字"),
    increaseText: t("Increase text size", "Aumentar el tamaño del texto", "放大文字"),
    highContrast: t("High contrast", "Alto contraste", "高对比度"),
    guideButton: t("Accessibility Guides", "Guías de accesibilidad", "无障碍指南"),
    guideTitle: t("Accessibility guides", "Guías de accesibilidad", "无障碍指南"),
    guideIntro: t(
      "Choose the reading experience that works for you.",
      "Elige la forma de lectura que mejor te funcione.",
      "选择最适合你的阅读方式。",
    ),
    guideItems: [
      t(
        "Use A− and A+ to adjust text size, or your browser’s zoom controls to enlarge the whole page.",
        "Usa A− y A+ para cambiar el tamaño del texto, o el zoom de tu navegador para ampliar toda la página.",
        "使用 A− 和 A+ 调整文字大小，或用浏览器的缩放功能放大整个页面。",
      ),
      t(
        "Turn on High contrast for light text on a dark background.",
        "Activa Alto contraste para ver texto claro sobre un fondo oscuro.",
        "打开“高对比度”，以深色背景显示浅色文字。",
      ),
      t(
        "Use Tab and Shift + Tab to move between links and controls; press Enter to open a story, or Space to activate a button.",
        "Usa Tab y Mayús + Tab para moverte entre enlaces y controles; pulsa Intro para abrir una historia o la barra espaciadora para activar un botón.",
        "用 Tab 和 Shift + Tab 在链接和按钮之间移动；按 Enter 打开故事，按空格键使用按钮。",
      ),
      t(
        "The timeline preview includes selected historical events. Choose an event to read more, or follow the link to the full interactive timeline.",
        "La vista previa de la línea de tiempo incluye algunos acontecimientos históricos. Elige uno para leer más, o sigue el enlace a la línea de tiempo interactiva completa.",
        "时间线预览列出了部分历史事件。选择一个事件可以阅读更多内容，也可以通过链接打开完整的互动时间线。",
      ),
      t(
        "Your device’s reduced-motion preference is respected.",
        "Se respeta la preferencia de movimiento reducido de tu dispositivo.",
        "网站会遵循你设备的“减少动态效果”设置。",
      ),
      t(
        "Story pages include a Google translate menu for the story text only. Using it sends that story text to Google to create a machine translation.",
        "Las páginas de historias incluyen un menú de traducción de Google solo para el texto de la historia. Al usarlo, ese texto se envía a Google para crear una traducción automática.",
        "故事页提供 Google 翻译菜单，只翻译故事正文。使用时，故事文字会发送给 Google 以生成机器翻译。",
      ),
      t(
        "To translate the rest of the website chrome, use your browser tools: Chrome (right click → Translate to…), Safari (View → Translation), Edge (right click → Translate to…).",
        "Para traducir el resto de la interfaz del sitio, usa las herramientas del navegador: Chrome (clic derecho → Traducir a…), Safari (Visualización → Traducción), Edge (clic derecho → Traducir a…).",
        "若要翻译网站其余界面，请使用浏览器自带工具：Chrome（右键 → 翻译成…）、Safari（显示 → 翻译）、Edge（右键 → 翻译成…）。",
      ),
    ],
    guideLinks: [
      {
        label: t(
          "Browser text-size guide (opens in a new tab)",
          "Guía para cambiar el tamaño del texto en el navegador (se abre en una pestaña nueva)",
          "浏览器文字大小指南（在新标签页打开）",
        ),
        url: "https://support.mozilla.org/en-US/kb/font-size-and-zoom-increase-size-of-web-pages",
      },
      {
        label: t(
          "NVDA screen reader resources (opens in a new tab)",
          "Recursos del lector de pantalla NVDA (se abre en una pestaña nueva)",
          "NVDA 读屏软件资源（在新标签页打开）",
        ),
        url: "https://www.nvaccess.org/",
      },
    ],
    guideClose: t("Close guide", "Cerrar guía", "关闭指南"),
  },
  heroEyebrow: t("Our Way of Life Archive", "Archivo Our Way of Life", "我们的生活方式档案"),
  heroTitleLead: t(
    "Amplifying the lifelong work and commitment of",
    "Amplificando el trabajo y el compromiso de toda una vida de",
    "彰显",
  ),
  heroTitleAccent: t(
    "African American, Latine, and Chinese immigrant elders.",
    "las personas mayores afroamericanas, latinas y chinas.",
    "非裔美国人、拉丁裔和华裔长者",
  ),
  heroTitleEnd: t("", "", "毕生的付出与奉献。"),
  heroIntro: t("", "", ""),
  exploreLabel: t("Explore Stories", "Explorar historias", "探索故事"),
  shareLabel: t("Share Your Story", "Comparte tu historia", "分享你的故事"),
  photo: {
    src: "/images/home-archive-photo.png",
    width: 1147,
    height: 758,
    alt: t(
      "Community members of different generations marching together behind a D.A.R.E. banner.",
      "Miembros de la comunidad de distintas generaciones marchan juntos detrás de una pancarta de D.A.R.E.",
      "不同世代的社区成员在 D.A.R.E. 横幅后一起游行。",
    ),
  },
  photoCaptionLabel: t("FROM THE ARCHIVE", "DEL ARCHIVO", "档案影像"),
  photoCaption: t(
    "Community participation, across generations.",
    "Participación comunitaria a través de las generaciones.",
    "跨越世代的社区参与。",
  ),
  volumesEyebrow: t("The Story Collections", "Las colecciones de historias", "故事合集"),
  volumesTitle: t("Their words. Their lives.", "Sus palabras. Sus vidas.", "他们的话语，他们的人生。"),
  timelineEyebrow: t("Lives Across Time", "Vidas a través del tiempo", "跨越时间的人生"),
  timelineTitle: t("Weaving our history.", "Tejiendo nuestra historia.", "编织我们的历史。"),
  timelineParagraphs: [
    timelineIntro,
    t(
      "Through interactive timelines, discover how older adults have experienced, responded to, and helped shape history across generations.",
      "A través de líneas de tiempo interactivas, descubre cómo las personas mayores han vivido, enfrentado y ayudado a forjar la historia a lo largo de generaciones.",
      "通过互动时间线，了解长者如何跨越世代经历历史、回应历史，并参与塑造历史。",
    ),
  ],
  timelineLinkLabel: t(
    "Explore the Interactive Timeline",
    "Explorar la línea de tiempo interactiva",
    "探索互动时间线",
  ),
  timelinePreviewEyebrow: t("A Glimpse of the Timeline", "Un vistazo a la línea de tiempo", "时间线一瞥"),
  historyEvents: [
    {
      period: t("1400s", "Siglo XV", "15世纪"),
      title: t("Colonization of the Americas", "La colonización de las Américas", "美洲殖民"),
      description: t(
        "Participants reflect on colonization and its enduring effects on culture, identity, and community.",
        "Los participantes reflexionan sobre la colonización y sus efectos duraderos en la cultura, la identidad y la comunidad.",
        "参与者回顾殖民历史，以及它对文化、身份认同和社区的长远影响。",
      ),
    },
    {
      period: t("1790", "1790", "1790年"),
      title: t("The Naturalization Act", "La Ley de Naturalización", "《归化法》"),
      description: t(
        "The Naturalization Act restricted eligibility for citizenship to “free white persons,” tying citizenship to race.",
        "La Ley de Naturalización limitó el derecho a la ciudadanía a las «personas blancas libres», vinculando la ciudadanía con la raza.",
        "《归化法》规定只有“自由白人”才能入籍，把公民身份与种族绑在一起。",
      ),
    },
    {
      period: t("1910", "1910", "1910年"),
      title: t("The Great Migration", "La Gran Migración", "大迁徙"),
      description: t(
        "African Americans moved from the South to cities in the North and West, reshaping communities and cultural life.",
        "Las personas afroamericanas se mudaron del Sur a ciudades del Norte y del Oeste, transformando las comunidades y la vida cultural.",
        "非裔美国人从南方迁往北方和西部的城市，重塑了社区和文化生活。",
      ),
    },
    {
      period: t("1954–1968", "1954–1968", "1954–1968年"),
      title: t("The Civil Rights Movement", "El Movimiento por los Derechos Civiles", "民权运动"),
      description: t(
        "Organizing, protest, and collective action challenged racial segregation and advanced the struggle for equal rights.",
        "La organización, la protesta y la acción colectiva desafiaron la segregación racial e impulsaron la lucha por la igualdad de derechos.",
        "组织、抗议和集体行动挑战了种族隔离，推动了争取平等权利的斗争。",
      ),
    },
    {
      period: t("Ongoing", "En curso", "持续至今"),
      title: t("Black Lives Matter", "Black Lives Matter", "“黑人的命也是命”运动"),
      description: t(
        "Community organizing and protest continue the struggle against anti-Black racism and racial injustice.",
        "La organización comunitaria y la protesta continúan la lucha contra el racismo antinegro y la injusticia racial.",
        "社区组织和抗议活动延续着反对反黑人种族主义和种族不公的斗争。",
      ),
    },
  ],
  contributeEyebrow: t("Keep the Story Going", "Que la historia continúe", "让故事延续"),
  contributeTitle: t(
    "Your life is part of our shared history.",
    "Tu vida es parte de nuestra historia compartida.",
    "你的人生是我们共同历史的一部分。",
  ),
  contributeBody: t(
    "We invite older adults to share their civic participation story.",
    "Invitamos a las personas mayores a compartir su historia de participación cívica.",
    "我们邀请长者分享他们的公民参与故事。",
  ),
  contributeButton: t("Share Your Story", "Comparte tu historia", "分享你的故事"),
  researchEyebrow: t("For Researchers & Educators", "Para investigadores y educadores", "致研究者与教育工作者"),
  researchTitle: t(
    "Resources for Research, Advocacy & Community Engagement",
    "Recursos para la investigación, la incidencia y la participación comunitaria",
    "研究、倡导与社区参与资源",
  ),
  researchBody: timelineIntro,
  resources: [
    { title: t("Ethical Data Guidelines", "Pautas éticas sobre los datos", "数据伦理准则"), path: "/research/methodology" },
    { title: t("Transcript Access Request", "Solicitud de acceso a las transcripciones", "访谈记录访问申请"), path: "/research" },
    { title: t("Selected Publications", "Publicaciones seleccionadas", "精选论文"), path: "/research/publications" },
  ],
};
