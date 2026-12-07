import type { SurveyLanguage } from "@/lib/survey/types";

const chrome = {
  basicTitle: { en: "Basic Info", es: "Información básica", zh: "基本信息" },
  requiredHint: {
    en: "Please fill in every field before continuing.",
    es: "Por favor, complete todos los campos antes de continuar.",
    zh: "请在继续之前填写所有字段。",
  },
  next: { en: "Next", es: "Siguiente", zh: "下一步" },
  back: { en: "Back", es: "Atrás", zh: "返回" },
  skip: { en: "Skip", es: "Omitir", zh: "跳过" },
  submit: { en: "Submit Your Story", es: "Enviar Su Historia", zh: "提交您的故事" },
  record: { en: "Record your answer", es: "Grabe su respuesta", zh: "录制您的回答" },
  stopRecord: { en: "Stop recording", es: "Detener grabación", zh: "停止录制" },
  listening: { en: "Recording…", es: "Grabando…", zh: "正在录音…" },
  saved: { en: "Recording saved.", es: "Grabación guardada.", zh: "录音已保存。" },
  deleteRecording: { en: "Delete recording", es: "Eliminar grabación", zh: "删除录音" },
  reRecord: { en: "Record again", es: "Grabar de nuevo", zh: "重新录制" },
  denied: {
    en: "Microphone access was denied or is unavailable. You can still type your answer.",
    es: "No se pudo usar el micrófono. Todavía puede escribir su respuesta.",
    zh: "无法使用麦克风。您仍可以打字填写回答。",
  },
  unsupported: {
    en: "This browser cannot record audio. Please type your answer.",
    es: "Este navegador no puede grabar audio. Por favor, escriba su respuesta.",
    zh: "此浏览器无法录音。请用打字填写回答。",
  },
  tooLong: {
    en: "Recordings are limited to 5 minutes. Recording stopped.",
    es: "Las grabaciones tienen un límite de 5 minutos. Se detuvo la grabación.",
    zh: "录音最长 5 分钟，已自动停止。",
  },
  attachmentsTooLarge: {
    en: "All attachments together must be under 20MB. Shorten your recordings or type your answers instead.",
    es: "Todos los archivos juntos deben pesar menos de 20 MB. Acorte las grabaciones o escriba sus respuestas.",
    zh: "所有附件合计不能超过 20MB。请缩短录音，或改用打字回答。",
  },
  answerPlaceholder: { en: "Type your answer here...", es: "Escriba su respuesta aquí...", zh: "在此输入您的回答..." },
  or: { en: "You can also:", es: "También puede:", zh: "您也可以：" },
  of: { en: "of", es: "de", zh: "/" },
  thankYou: { en: "Thank You", es: "Gracias", zh: "感谢您" },
  reviewed: {
    en: "Your submission will be reviewed for posting.",
    es: "Su envío será revisado para su publicación.",
    zh: "您的提交将经过审阅后发布。",
  },
  cancel: { en: "Cancel", es: "Cancelar", zh: "取消" },
  confirm: { en: "Yes, Submit", es: "Sí, Enviar", zh: "确认提交" },
  upload: { en: "Upload your creative work", es: "Suba su obra creativa", zh: "上传您的创意作品" },
  uploadHint: {
    en: "Large images are automatically resized.",
    es: "Las imágenes grandes se redimensionan automáticamente.",
    zh: "较大的图片将自动缩小尺寸。",
  },
  fileTooLarge: {
    en: "That file is too large. Try a smaller image or a shorter recording.",
    es: "Ese archivo es demasiado grande. Pruebe con una imagen más pequeña o una grabación más corta.",
    zh: "文件过大。请换较小的图片或更短的录音。",
  },
  notImage: {
    en: "Please choose an image file.",
    es: "Por favor, elija un archivo de imagen.",
    zh: "请选择一个图片文件。",
  },
  sending: { en: "Submitting...", es: "Enviando...", zh: "提交中..." },
  received: {
    en: "The archive received your response. It is not published.",
    es: "El archivo recibió su respuesta. No está publicada.",
    zh: "档案馆已收到您的回答。内容尚未发布。",
  },
  emailFailed: {
    en: "We could not send your submission. Please email your story directly to ourwayoflifearchive@gmail.com.",
    es: "No pudimos enviar su respuesta. Por favor, envíe su historia por correo a ourwayoflifearchive@gmail.com.",
    zh: "未能发送您的提交。请将您的故事直接发邮件到 ourwayoflifearchive@gmail.com。",
  },
} as const;

export function chromeText(key: keyof typeof chrome, lang: SurveyLanguage) {
  return chrome[key][lang];
}
