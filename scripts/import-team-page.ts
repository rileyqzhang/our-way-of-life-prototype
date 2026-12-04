import { createReadStream } from "node:fs";
import { writeFileSync } from "node:fs";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";

loadEnvConfig(process.cwd());

type Lang = "en" | "es" | "zh";

function localeString(en: string, es: string, zh: string) {
  return { _type: "localeString", en, es, zh };
}

function localeText(en: string, es: string, zh: string) {
  return { _type: "localeText", en, es, zh };
}

function blocks(paragraphs: string[]) {
  return paragraphs.map((text, index) => ({
    _type: "block",
    _key: `b${index + 1}`,
    style: "normal",
    markDefs: [],
    children: [{ _type: "span", _key: `s${index + 1}`, text, marks: [] }],
  }));
}

function localeBlock(en: string[], es: string[], zh: string[]) {
  return { _type: "localeBlock", en: blocks(en), es: blocks(es), zh: blocks(zh) };
}

async function main() {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  if (!projectId || !token) throw new Error("Sanity credentials missing");
  const client = createClient({ projectId, dataset, apiVersion: "2024-10-01", token, useCdn: false });

  // Story page banner wording
  await client.createOrReplace({
    _id: "storyPage",
    _type: "storyPage",
    toldInEnglish: localeText(
      "This story is told in English. Use your browser's translate option to read it in English.",
      "Esta historia está contada en inglés. Usa la opción de traducción de tu navegador para leerla en español.",
      "这个故事以英语讲述。可以使用浏览器的翻译功能阅读中文版本。",
    ),
    toldInSpanish: localeText(
      "This story is told in Spanish. Use your browser's translate option to read it in English.",
      "Esta historia está contada en español. Usa la opción de traducción de tu navegador para leerla en español.",
      "这个故事以西班牙语讲述。可以使用浏览器的翻译功能阅读中文版本。",
    ),
    toldInChinese: localeText(
      "This story is told in Chinese. Use your browser's translate option to read it in English.",
      "Esta historia está contada en chino. Usa la opción de traducción de tu navegador para leerla en español.",
      "这个故事以中文讲述。可以使用浏览器的翻译功能阅读中文版本。",
    ),
    translateHelp: localeString("How to translate this page", "Cómo traducir esta página", "如何翻译此页面"),
  });

  // Home share banner body
  await client
    .patch("homePage")
    .set({
      contributeBody: localeText(
        "We invite older adults to share their civic participation story.",
        "Invitamos a las personas mayores a compartir su historia de participación cívica.",
        "我们邀请长者分享他们的公民参与故事。",
      ),
    })
    .commit();

  // About page wording
  await client.createOrReplace({
    _id: "aboutPage",
    _type: "aboutPage",
    eyebrow: localeString("Our Way of Life Archive", "Archivo Our Way of Life", "我们的生活方式档案"),
    title: localeString("Our Team", "Nuestro equipo", "我们的团队"),
  });

  // Photo upload for Laurent
  const photoPath = "_prototype/src/imports/reyes.laurent_1761783150.jpg";
  const asset = await client.assets.upload("image", createReadStream(photoPath), {
    filename: "reyes.laurent_1761783150.jpg",
    contentType: "image/jpeg",
  });

  const members = [
    {
      _id: "teamMember-laurent-reyes",
      _type: "teamMember",
      name: "Laurent Reyes, Ph.D.",
      isLead: true,
      displayOrder: 0,
      role: localeString("Assistant Professor", "Profesora asistente", "助理教授"),
      photo: {
        _type: "image",
        asset: { _type: "reference", _ref: asset._id },
        alt: localeString("Laurent Reyes", "Laurent Reyes", "Laurent Reyes"),
      },
      websiteUrl: "https://socialwelfare.berkeley.edu/people/laurent-reyes-0",
      websiteLabel: localeString(
        "Professor Reyes’s UC Berkeley profile",
        "Perfil de la profesora Reyes en UC Berkeley",
        "Reyes 教授的 UC Berkeley 主页",
      ),
      bio: localeBlock(
        [
          "Dr. Reyes is an activist scholar, storyteller, and professor in UC Berkeley School of Social Welfare. As a Latina immigrant raised in West New York, NJ, she recognizes the strengths that are inherent in communities that have been historically marginalized.",
          "Her research centers on the experiences of Latinx and Black elders throughout the life course to understand the influence of socio-political developments on individuals’ lives and participation. The goal of this research is to shift our focus and resources towards the work and solutions that communities of color have utilized to survive and build their communities despite systemic oppression. To do this, Dr. Reyes works with community members, artists, and non-profit organizations.",
        ],
        [
          "La Dra. Reyes es una académica activista, narradora y profesora en la UC Berkeley School of Social Welfare. Como inmigrante latina criada en West New York, NJ, reconoce las fortalezas inherentes a las comunidades que han sido históricamente marginadas.",
          "Su investigación se centra en las experiencias de personas mayores latinas y negras a lo largo del curso de vida para comprender la influencia de los desarrollos sociopolíticos en la vida y la participación de las personas. El objetivo de esta investigación es desplazar nuestro enfoque y recursos hacia el trabajo y las soluciones que las comunidades de color han utilizado para sobrevivir y construir sus comunidades a pesar de la opresión sistémica. Para ello, la Dra. Reyes colabora con miembros de la comunidad, artistas y organizaciones sin fines de lucro.",
        ],
        [
          "Reyes 博士是一位行动派学者、故事讲述者，也是 UC Berkeley School of Social Welfare 的教授。作为在新泽西州 West New York 长大的拉丁裔移民，她深知那些长期被边缘化的社区本身所蕴含的力量。",
          "她的研究聚焦拉丁裔和非裔长者贯穿生命历程的经验，以理解社会政治发展如何影响个人生活与参与。这项研究的目标，是把我们的关注与资源转向有色人种社区在系统性压迫下用以生存并建设社区的实践与解决方案。为此，Reyes 博士与社区成员、艺术家和非营利组织合作。",
        ],
      ),
    },
    {
      _id: "teamMember-xuan-tang",
      _type: "teamMember",
      name: "Xuan Tang",
      isLead: false,
      displayOrder: 1,
      role: localeString(
        "Digital Artist & Creative technologist",
        "Artista digital y tecnóloga creativa",
        "数字艺术家与创意技术专家",
      ),
      websiteUrl: "https://thewordiwishedtosay.github.io/Xuan-Website/",
      websiteLabel: localeString("Xuan Tang’s personal website", "Sitio personal de Xuan Tang", "Xuan Tang 的个人网站"),
      bio: localeBlock(
        [
          "Xuan Tang is a Chinese queer multimedia artist, creative technologist, and third-year student at UC Berkeley studying Comparative Literature and Cognitive Science. In their personal artistic practice, they work across digital media to explore psychedelic surrealism and the porous boundaries between the organic and the artificial. Alongside their studio work, Xuan leads community-oriented graphic design and UI/UX projects dedicated to amplifying marginalized narratives.",
        ],
        [
          "Xuan Tang es una artista multimedia queer china, tecnóloga creativa y estudiante de tercer año en UC Berkeley, donde estudia Literatura Comparada y Ciencias Cognitivas. En su práctica artística personal, trabaja a través de medios digitales para explorar el surrealismo psicodélico y los límites porosos entre lo orgánico y lo artificial. Junto a su trabajo de estudio, Xuan lidera proyectos de diseño gráfico y UI/UX orientados a la comunidad y dedicados a amplificar narrativas marginadas.",
        ],
        [
          "Xuan Tang 是一位华裔酷儿多媒体艺术家、创意技术专家，也是 UC Berkeley 三年级学生，主修比较文学与认知科学。在个人艺术实践中，他们跨数字媒介探索迷幻超现实主义，以及有机与人造之间可渗透的边界。在工作室创作之外，Xuan 还主导面向社区的平面设计与 UI/UX 项目，致力于放大边缘化叙事。",
        ],
      ),
    },
    {
      _id: "teamMember-riley-zhang",
      _type: "teamMember",
      name: "Riley Zhang",
      isLead: false,
      displayOrder: 2,
      role: localeString("Web Developer", "Desarrolladora web", "网页开发者"),
      websiteUrl: "https://rileyzhang.com/",
      websiteLabel: localeString("Riley Zhang’s personal website", "Sitio personal de Riley Zhang", "Riley Zhang 的个人网站"),
      bio: localeBlock(
        [
          "Born and raised in Chengdu, China, Riley Zhang is an undergraduate student at UC Berkeley with interests in computer science, cognitive science, and interdisciplinary arts. Her background in music and the arts has shaped her interest in the relationship between technology, creativity, and human experience.",
          "As the web developer for the Our Way of Life Archive, Riley built the new trilingual website from the ground up, developed a content management system that allows the research team to maintain the archive independently, and migrated and organized the oral histories of 33 participants by life stage. Through this project, she hopes to make personal histories more accessible and help preserve stories across generations and cultures.",
        ],
        [
          "Nacida y criada en Chengdu, China, Riley Zhang es estudiante de grado en UC Berkeley, con intereses en ciencias de la computación, ciencias cognitivas y artes interdisciplinarias. Su trayectoria en la música y las artes ha moldeado su interés por la relación entre tecnología, creatividad y experiencia humana.",
          "Como desarrolladora web del Our Way of Life Archive, Riley construyó desde cero el nuevo sitio web trilingüe, desarrolló un sistema de gestión de contenidos que permite al equipo de investigación mantener el archivo de forma independiente, y migró y organizó las historias orales de 33 participantes por etapa de vida. A través de este proyecto, espera hacer más accesibles las historias personales y ayudar a preservar relatos a través de generaciones y culturas.",
        ],
        [
          "Riley Zhang 出生并成长于中国成都，是 UC Berkeley 的本科生，兴趣涵盖计算机科学、认知科学与跨学科艺术。她在音乐与艺术方面的背景，塑造了她对技术、创造力与人类经验之间关系的关注。",
          "作为 Our Way of Life Archive 的网页开发者，Riley 从零搭建了全新的三语网站，开发了让研究团队能够独立维护档案的内容管理系统，并按生命阶段迁移与整理了 33 位参与者的口述历史。通过这个项目，她希望让个人历史更容易被触达，并帮助跨世代、跨文化地保存故事。",
        ],
      ),
    },
  ];

  for (const member of members) {
    await client.createOrReplace(member as any);
  }

  const review = [
    "# Team page translation review",
    "",
    "English text matches the prototype. Spanish and Chinese below are for checking.",
    "",
    "## Laurent Reyes, Ph.D.",
    "",
    "### Role",
    "- ES: Profesora asistente",
    "- ZH: 助理教授",
    "",
    "### Link label",
    "- ES: Perfil de la profesora Reyes en UC Berkeley",
    "- ZH: Reyes 教授的 UC Berkeley 主页",
    "",
    "### Bio ES",
    ...members[0].bio.es.map((b: any) => `- ${b.children[0].text}`),
    "",
    "### Bio ZH",
    ...members[0].bio.zh.map((b: any) => `- ${b.children[0].text}`),
    "",
    "## Xuan Tang",
    "",
    "### Role",
    "- ES: Artista digital y tecnóloga creativa",
    "- ZH: 数字艺术家与创意技术专家",
    "",
    "### Bio ES",
    ...members[1].bio.es.map((b: any) => `- ${b.children[0].text}`),
    "",
    "### Bio ZH",
    ...members[1].bio.zh.map((b: any) => `- ${b.children[0].text}`),
    "",
    "## Riley Zhang",
    "",
    "### Role",
    "- ES: Desarrolladora web",
    "- ZH: 网页开发者",
    "",
    "### Bio ES",
    ...members[2].bio.es.map((b: any) => `- ${b.children[0].text}`),
    "",
    "### Bio ZH",
    ...members[2].bio.zh.map((b: any) => `- ${b.children[0].text}`),
    "",
  ].join("\n");
  writeFileSync("source-documents/translations/team-review.md", `${review}\n`);
  console.log("Imported aboutPage, 3 team members, storyPage wording, home contributeBody.");
  console.log("Wrote source-documents/translations/team-review.md");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
