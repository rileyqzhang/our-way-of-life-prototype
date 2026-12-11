import { localeTitleFromParts, type LocalizedHomeTitle } from "@/lib/content/home-title";
import type { LocalizedText } from "@/lib/timeline/types";

export type HomeEvent = { period: LocalizedText; title: LocalizedText; description: LocalizedText };
export type HomeResource = { title: LocalizedText; path: string };
export type GuideCard = {
  title: LocalizedText;
  body: LocalizedText;
  linkLabel: LocalizedText;
  url: string;
};

export type AccessibilityCopy = {
  skipLink: LocalizedText;
  textSize: LocalizedText;
  decreaseText: LocalizedText;
  increaseText: LocalizedText;
  /** Button label; UI string is “Darken Screen” (still toggles high-contrast mode). */
  highContrast: LocalizedText;
  guideButton: LocalizedText;
  guideTitle: LocalizedText;
  guideIntro: LocalizedText;
  guideCards: GuideCard[];
  guideLinkNote: LocalizedText;
  guideClose: LocalizedText;
};

export type HomeContent = {
  accessibility: AccessibilityCopy;
  heroEyebrow: LocalizedText;
  heroTitle: LocalizedHomeTitle;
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
    highContrast: t("Darken Screen", "Oscurecer pantalla", "加深屏幕"),
    guideButton: t(
      "Need Help Reading or Browsing?",
      "¿Necesitas ayuda para leer o navegar?",
      "需要阅读或浏览帮助？",
    ),
    guideTitle: t(
      "Need Help Reading or Browsing?",
      "¿Necesitas ayuda para leer o navegar?",
      "需要阅读或浏览帮助？",
    ),
    guideIntro: t(
      "Use the buttons at the very top of the page to make words bigger or darken the screen. If you use a Windows computer, these free tools can also help:",
      "Usa los botones en la parte superior de la página para agrandar el texto u oscurecer la pantalla. Si usas una computadora con Windows, estas herramientas gratuitas también pueden ayudar:",
      "用页面最上方的按钮可以放大文字或加深屏幕。如果你使用 Windows 电脑，这些免费工具也能提供帮助：",
    ),
    guideCards: [
      {
        title: t(
          "Have the Words Read Out Loud",
          "Haz que las palabras se lean en voz alta",
          "让文字朗读出来",
        ),
        body: t(
          "Download NVDA, a free program for Windows computers that reads the text on this website out loud for visitors who are blind or have trouble seeing.",
          "Descarga NVDA, un programa gratuito para computadoras Windows que lee en voz alta el texto de este sitio para visitantes ciegos o con baja visión.",
          "下载 NVDA——一款面向 Windows 的免费读屏软件，可把本网站的文字读出来，帮助盲人或视力不便的访客。",
        ),
        linkLabel: t("Download NVDA (Free)", "Descargar NVDA (gratis)", "下载 NVDA（免费）"),
        url: "https://www.nvaccess.org/download/",
      },
      {
        title: t(
          "Move Around Using Only Your Keyboard",
          "Muévete solo con el teclado",
          "只用键盘浏览",
        ),
        body: t(
          "Learn how to use simple keys like Tab and Enter to explore this website easily without needing a computer mouse.",
          "Aprende a usar teclas sencillas como Tab e Intro para explorar este sitio fácilmente sin necesitar un mouse.",
          "学习用 Tab、Enter 等简单按键浏览本网站，不必依赖鼠标。",
        ),
        linkLabel: t("Windows Keyboard Guide", "Guía de teclado de Windows", "Windows 键盘指南"),
        url: "https://support.microsoft.com/en-us/accessibility/windows/keyboard-shortcuts-in-windows",
      },
    ],
    guideLinkNote: t(
      "Both links open in a new tab.",
      "Ambos enlaces se abren en una pestaña nueva.",
      "两个链接都会在新标签页打开。",
    ),
    guideClose: t("Close guide", "Cerrar guía", "关闭指南"),
  },
  heroEyebrow: t("Our Way of Life Archive", "Archivo Our Way of Life", "我们的生活方式档案"),
  heroTitle: localeTitleFromParts(
    t(
      "Amplifying the lifelong work and commitment of",
      "Amplificando el trabajo y el compromiso de toda una vida de",
      "彰显",
    ),
    t(
      "African American, Latine, and Chinese immigrant elders.",
      "las personas mayores afroamericanas, latinas y chinas.",
      "非裔美国人、拉丁裔和华裔长者",
    ),
    t("", "", "毕生的付出与奉献。"),
    "def",
  ),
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
