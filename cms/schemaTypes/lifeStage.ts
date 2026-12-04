export const lifeStages = [
  { value: "youth", title: "Youth and Adolescence (-18)" },
  { value: "adulthood", title: "Adulthood (20-59)" },
  { value: "olderAdulthood", title: "Older Adulthood (60+)" },
] as const;

export type LifeStage = (typeof lifeStages)[number]["value"];

const labels = {
  en: {
    youth: "Youth and Adolescence (-18)",
    adulthood: "Adulthood (20-59)",
    olderAdulthood: "Older Adulthood (60+)",
  },
  es: {
    youth: "Juventud y adolescencia (-18)",
    adulthood: "Edad adulta (20-59)",
    olderAdulthood: "Edad adulta mayor (60+)",
  },
  zh: {
    youth: "青少年（-18）",
    adulthood: "成年（20-59）",
    olderAdulthood: "老年（60+）",
  },
} as const;

export function lifeStageTitle(value: string | null | undefined, lang: keyof typeof labels = "en") {
  if (!lifeStages.some((stage) => stage.value === value)) return undefined;
  return labels[lang][value as LifeStage];
}
