// TODOS os seletores do YouTube Studio ficam aqui. Por texto/papel (getByRole/getByText) e não por classes CSS,
// com suporte ao Studio em português E inglês. Quando o YouTube mudar a tela, é só ajustar este arquivo.
// Os poucos seletores por atributo usam nomes semânticos estáveis do Studio (name="..." dos rádios, input de arquivo).
import type { Locator, Page } from "playwright-core";

export const STUDIO_URL = "https://studio.youtube.com";
/** ID do canal ativo na URL do Studio (studio.youtube.com/channel/UC…). */
export const CHANNEL_ID_IN_URL = /studio\.youtube\.com\/channel\/(UC[\w-]{22})/;
export const LOGIN_URL = /accounts\.google\.com|\/signin|ServiceLogin/i;

export const TEXT = {
  create: /^(Create|Criar)$/i,
  uploadVideos: /^(Upload videos|Enviar vídeos|Fazer upload de vídeos)$/i,
  titleBox: /(Add a title|title that describes|Adicione um título|título que descreva)/i,
  descriptionBox: /(Tell viewers|Fale sobre seu vídeo|Conte aos espectadores|Diga aos espectadores)/i,
  notForKids: /(No, it's not made for kids|Não, não é conteúdo para crianças|Não é conteúdo para crianças)/i,
  // o nome acessível do botão "Mostrar mais" é "Exibir configurações avançadas" (en: "Show advanced settings")
  showMore: /^(Show more|Mostrar mais|Mostrar tudo|Exibir configurações avançadas|Show advanced settings)$/i,
  tags: /^(Tags|Tag)$/i,
  next: /^(Next|Próxima|Próximo|Avançar)$/i,
  schedule: /^(Schedule|Programar|Agendar)$/i,
  // botão final do assistente (Salvar / Programar / Publicar)
  done: /^(Save|Salvar|Schedule|Programar|Agendar|Publish|Publicar)$/i,
  uploading: /(Uploading|Enviando|Carregando|Fazendo upload)[^%]*\d+\s*%/i,
  uploadDone: /(Upload complete|Upload concluído|Envio concluído|Checks complete|Verificações concluídas|Processing|Processando)/i,
  dailyLimit: /(daily upload limit|limite diário de (envio|upload|uploads))/i,
  thumbnailUpload: /^(Enviar arquivo|Fazer upload de arquivo|Upload file|Upload thumbnail|Enviar miniatura)$/i,
  thumbnailPreview: /^(Miniatura enviada|Uploaded thumbnail|Thumbnail uploaded)$/i,
  // legendas (.srt) — passo "Elementos do vídeo" → Adicionar legendas
  subtitlesRow: /(Add subtitles|Adicionar legendas)/i,
  subtitlesAdd: /^(Add|Adicionar)$/i,
  subtitlesLanguagePrompt: /(Select (your |the )?video('s)? language|Selecione o idioma do vídeo|Selecionar idioma do vídeo|Escolha o idioma do vídeo)/i,
  confirm: /^(Confirm|Confirmar|OK)$/i,
  subtitlesUploadFile: /^(Upload file|Enviar arquivo|Fazer upload de arquivo|Carregar arquivo)$/i,
  subtitlesWithTiming: /(With timing|Com marcação de tempo|Com tempo|Com sincronização)/i,
  continue: /^(Continue|Continuar)$/i,
  subtitlesDone: /^(Done|Concluído|Concluir)$/i,
  close: /^(Close|Fechar|Cancel|Cancelar)$/i,
  thumbnailNeedsVerify: /(verify your account|verifique sua conta|verificar a conta).*thumbnail|thumbnail.*(verify|verifi)/i,
};

/**
 * Kit do canal (Fase 15): Personalização do canal (Identidade visual / Informações básicas) e Playlists.
 * Ainda não conferidos no Studio de verdade (ver docs/PENDENTE.md): cada passo salva screenshot + árvore de acessibilidade.
 */
export const KIT_TEXT = {
  brandingTab: /^(Branding|Identidade visual|Marca|Imagens)$/i,
  basicInfoTab: /^(Basic info|Informações básicas)$/i,
  profileTab: /^(Profile|Perfil)$/i,
  pictureSection: /^(Picture|Profile picture|Imagem|Imagem do perfil|Foto do perfil|Foto de perfil)$/i,
  bannerSection: /^(Banner image|Banner|Imagem do banner)$/i,
  watermarkSection: /^(Video watermark|Marca d.água do vídeo|Marca d.água)$/i,
  // o botão é "Enviar" quando não tem imagem e "Alterar" quando já tem
  uploadButton: /^(Upload|Change|Enviar|Alterar|Fazer upload|Carregar)$/i,
  dialogDone: /^(Done|Concluído|Concluir|Save|Salvar)$/i,
  watermarkEntireVideo: /^(Entire video|Vídeo inteiro|Todo o vídeo)$/i,
  descriptionBox: /(Description|Descrição|Tell viewers about your channel|Fale sobre seu canal|Conte aos espectadores)/i,
  publish: /^(Publish|Publicar)$/i,
  published: /(Changes published|Alterações publicadas|published|publicad[ao]s?)/i,
  imageTooBig: /(file is too (big|large)|arquivo (é )?muito grande|too small|muito pequen)/i,
  newPlaylist: /^(New playlist|Nova playlist|Criar playlist|Create playlist)$/i,
  playlistTitle: /(Title|Título|Add title|Adicionar título|Escolha um título|Choose a title)/i,
  playlistDescription: /(Description|Descrição|Add description|Adicionar descrição)/i,
  playlistVisibility: /^(Visibility|Visibilidade)/i,
  public: /^(Public|Público)$/i,
  createPlaylist: /^(Create|Criar)$/i,
};

/**
 * Comentário fixado (Fase 13), na página do vídeo em youtube.com (o Studio não deixa comentar).
 * Ainda não conferidos num canal de verdade (ver docs/PENDENTE.md): cada passo salva screenshot + árvore de acessibilidade.
 */
export const COMMENT_TEXT = {
  addComment: /^(Add a comment|Adicione um comentário|Adicionar um comentário)(…|\.\.\.)?$/i,
  commentBox: /(Add a comment|Adicione um comentário|Adicionar um comentário)/i,
  submit: /^(Comment|Comentar|Reply|Responder)$/i,
  actionMenu: /^(Action menu|Menu de ações|Ações|Mais ações|More actions)$/i,
  pin: /^(Pin|Fixar)$/i,
  pinned: /(Pinned by|Fixado por|Fixado pelo|Comentário fixado)/i,
  commentsOff: /(Comments are turned off|Os comentários estão desativados|comentários foram desativados)/i,
  unavailable: /(Video unavailable|Vídeo indisponível|This video is private|Este vídeo é privado)/i,
};

export const commentSel = {
  placeholder: (p: Page) => p.getByText(COMMENT_TEXT.addComment).first(),
  box: (p: Page) => p.getByRole("textbox", { name: COMMENT_TEXT.commentBox }).first(),
  submit: (p: Page) => p.getByRole("button", { name: COMMENT_TEXT.submit }).first(),
  /** a conversa (comentário de 1º nível) que contém o trecho do nosso texto */
  thread: (p: Page, snippet: string) => p.locator("ytd-comment-thread-renderer").filter({ hasText: snippet }).first(),
  actionMenu: (thread: Locator) => thread.getByRole("button", { name: COMMENT_TEXT.actionMenu }).first(),
  pinItem: (p: Page) =>
    p.getByRole("menuitem", { name: COMMENT_TEXT.pin }).or(p.getByRole("option", { name: COMMENT_TEXT.pin })).or(p.getByText(COMMENT_TEXT.pin)).first(),
  pinConfirm: (p: Page) => p.getByRole("dialog").getByRole("button", { name: COMMENT_TEXT.pin }).last(),
};

/** Rádios do Studio têm atributo name semântico (não é classe CSS). */
export const RADIO = {
  notForKids: '[name="VIDEO_MADE_FOR_KIDS_NOT_MFK"]',
  altered: (yes: boolean) => `[name="VIDEO_HAS_ALTERED_CONTENT_${yes ? "YES" : "NO"}"]`,
  visibility: (v: "PRIVATE" | "UNLISTED" | "PUBLIC") => `[name="${v}"]`,
};

export const sel = {
  createButton: (p: Page) => p.getByRole("button", { name: TEXT.create }),
  // item do menu "Criar" (só dentro do menu: o Painel também tem um botão "Enviar vídeos" que fica coberto pelo menu)
  uploadMenuItem: (p: Page) => p.getByRole("menuitem", { name: TEXT.uploadVideos }).first(),
  videoFileInput: (p: Page) => p.locator('input[type="file"][name="Filedata"]').or(p.locator('input[type="file"]:not([accept*="image"])')).first(),
  titleBox: (p: Page) => p.getByRole("textbox", { name: TEXT.titleBox }).first(),
  descriptionBox: (p: Page) => p.getByRole("textbox", { name: TEXT.descriptionBox }).first(),
  // seção "Miniatura" → botão "Enviar arquivo" (abre a janela de escolher arquivo)
  thumbnailUploadButton: (p: Page) => p.getByRole("button", { name: TEXT.thumbnailUpload }).first(),
  // depois de enviada, a miniatura aparece como imagem na seção (o botão vira opção/“Alterar”)
  thumbnailPreview: (p: Page) => p.getByRole("button", { name: TEXT.thumbnailPreview }).first(),
  notForKids: (p: Page) => p.locator(RADIO.notForKids).or(p.getByRole("radio", { name: TEXT.notForKids })).first(),
  showMore: (p: Page) => p.getByRole("button", { name: TEXT.showMore }).first(),
  tagsInput: (p: Page) => p.getByRole("textbox", { name: TEXT.tags }).or(p.locator('input[aria-label="Tags"]')).first(),
  altered: (p: Page, yes: boolean) => p.locator(RADIO.altered(yes)).first(),
  nextButton: (p: Page) => p.getByRole("button", { name: TEXT.next }).first(),
  visibilityRadio: (p: Page, v: "PRIVATE" | "UNLISTED" | "PUBLIC") => p.locator(RADIO.visibility(v)).first(),
  scheduleExpand: (p: Page) => p.getByRole("button", { name: TEXT.schedule }).or(p.getByText(TEXT.schedule)).first(),
  // data/hora do agendamento: o gatilho da data e o campo de hora ficam dentro do bloco "Programar"
  dateTrigger: (p: Page) => p.locator("#datepicker-trigger").first(),
  dateInput: (p: Page) => p.locator("ytcp-date-picker input").first(),
  timeInput: (p: Page) => p.locator("#time-of-day-container input").first(),
  doneButton: (p: Page) => p.locator("#done-button").or(p.getByRole("button", { name: TEXT.done })).first(),
  // botão "Adicionar" da linha "Adicionar legendas" (o primeiro "Adicionar" do passo; o id é semântico)
  subtitlesAddButton: (p: Page) => p.locator("#subtitles-button").or(p.getByRole("button", { name: TEXT.subtitlesAdd })).first(),
  dialogButton: (p: Page, name: RegExp) => p.getByRole("dialog").getByRole("button", { name }).or(p.getByRole("button", { name })).first(),
  subtitlesUploadFile: (p: Page) =>
    p.getByRole("menuitem", { name: TEXT.subtitlesUploadFile }).or(p.getByRole("option", { name: TEXT.subtitlesUploadFile })).or(p.getByRole("button", { name: TEXT.subtitlesUploadFile })).first(),
  subtitlesWithTiming: (p: Page) => p.getByRole("radio", { name: TEXT.subtitlesWithTiming }).or(p.getByText(TEXT.subtitlesWithTiming)).first(),
  languageOption: (p: Page, name: RegExp) => p.getByRole("option", { name }).or(p.getByRole("menuitem", { name })).or(p.getByRole("menuitemradio", { name })).first(),
  languageDropdown: (p: Page) => p.getByRole("dialog").getByRole("button", { name: /(idioma|language)/i }).or(p.getByRole("dialog").getByRole("combobox")).first(),
  videoLink: (p: Page) => p.locator('a[href*="youtu.be/"], a[href*="youtube.com/shorts/"], a[href*="youtube.com/watch"]').first(),
};

/** Seções da Personalização do canal: o título da seção e o menor bloco em volta dele que tem o botão de enviar. */
export function kitSection(p: Page, heading: RegExp): Locator {
  return p.getByText(heading).first().locator("xpath=ancestor::*[.//button][1]");
}

export const kitSel = {
  tab: (p: Page, name: RegExp) => p.getByRole("tab", { name }).first(),
  uploadIn: (section: Locator) => section.getByRole("button", { name: KIT_TEXT.uploadButton }).first(),
  dialogDone: (p: Page) => p.getByRole("dialog").getByRole("button", { name: KIT_TEXT.dialogDone }).last(),
  descriptionBox: (p: Page) => p.getByRole("textbox", { name: KIT_TEXT.descriptionBox }).first(),
  publish: (p: Page) => p.getByRole("button", { name: KIT_TEXT.publish }).first(),
  newPlaylist: (p: Page) => p.getByRole("button", { name: KIT_TEXT.newPlaylist }).first(),
  newPlaylistMenu: (p: Page) => p.getByRole("menuitem", { name: KIT_TEXT.newPlaylist }).first(),
  playlistTitle: (p: Page) => p.getByRole("dialog").getByRole("textbox", { name: KIT_TEXT.playlistTitle }).first(),
  playlistDescription: (p: Page) => p.getByRole("dialog").getByRole("textbox", { name: KIT_TEXT.playlistDescription }).first(),
  playlistVisibility: (p: Page) => p.getByRole("dialog").getByRole("button", { name: KIT_TEXT.playlistVisibility }).or(p.getByRole("dialog").getByRole("combobox")).first(),
  publicOption: (p: Page) => p.getByRole("option", { name: KIT_TEXT.public }).or(p.getByRole("menuitemradio", { name: KIT_TEXT.public })).or(p.getByRole("radio", { name: KIT_TEXT.public })).first(),
  createPlaylist: (p: Page) => p.getByRole("dialog").getByRole("button", { name: KIT_TEXT.createPlaylist }).last(),
  watermarkEntireVideo: (p: Page) => p.getByRole("radio", { name: KIT_TEXT.watermarkEntireVideo }).first(),
};

/** Procura um texto em qualquer lugar da página (para avisos como limite diário). */
export async function pageHasText(p: Page, re: RegExp): Promise<boolean> {
  try {
    return re.test(await p.locator("body").innerText({ timeout: 3000 }));
  } catch {
    return false;
  }
}

export async function isVisible(l: Locator, timeout = 0): Promise<boolean> {
  try {
    if (timeout) await l.waitFor({ state: "visible", timeout });
    return await l.isVisible();
  } catch {
    return false;
  }
}
